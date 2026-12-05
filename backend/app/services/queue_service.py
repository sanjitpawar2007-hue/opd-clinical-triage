import asyncio
from datetime import datetime, timezone
from typing import Any

from fastapi import WebSocket
from sqlalchemy.orm import Session, joinedload

from app.models.patient import Patient
from app.models.queue_entry import QueueEntry
from app.models.triage_assessment import TriageAssessment
from app.models.user import User
from app.schemas.queue import QueueEntryOut
from app.services.audit_service import record_audit


class QueueWebSocketManager:
    """Manages active WebSocket clients subscribed to live OPD queue updates."""

    def __init__(self) -> None:
        self._connections: set[WebSocket] = set()

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self._connections.add(websocket)

    def disconnect(self, websocket: WebSocket) -> None:
        self._connections.discard(websocket)

    async def broadcast(self, payload: dict[str, Any]) -> None:
        dead: list[WebSocket] = []
        for ws in list(self._connections):
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)


queue_ws_manager = QueueWebSocketManager()


async def broadcast_queue_event(event: str, extra: dict[str, Any] | None = None) -> None:
    payload: dict[str, Any] = {
        "event": event,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    if extra:
        payload.update(extra)
    await queue_ws_manager.broadcast(payload)


def trigger_queue_broadcast_sync(event: str, extra: dict[str, Any] | None = None) -> None:
    try:
        loop = asyncio.get_running_loop()
        loop.create_task(broadcast_queue_event(event, extra))
    except RuntimeError:
        pass


def serialize_queue_entry(entry: QueueEntry, now: datetime | None = None) -> QueueEntryOut:
    current = now or datetime.now(timezone.utc)
    queued_at = entry.queued_at
    if queued_at.tzinfo is None:
        queued_at = queued_at.replace(tzinfo=timezone.utc)

    end_ref = entry.completed_at or entry.consultation_started_at or current
    if end_ref.tzinfo is None:
        end_ref = end_ref.replace(tzinfo=timezone.utc)

    waiting_sec = max(0, int((end_ref - queued_at).total_seconds()))
    assessment = entry.triage_assessment
    patient = entry.patient
    dept = entry.department

    return QueueEntryOut(
        id=entry.id,
        patient_id=patient.id,
        patient_uid=patient.patient_uid,
        patient_name=patient.full_name,
        age=patient.age,
        sex=patient.sex,
        chief_complaint=patient.chief_complaint,
        department_id=dept.id if dept else None,
        department_code=dept.code if dept else None,
        department_name=dept.name if dept else None,
        triage_assessment_id=assessment.id if assessment else None,
        priority_level=entry.priority_level,
        triage_label=assessment.triage_label if assessment else f"Priority {entry.priority_level}",
        status=entry.status,
        is_emergency=entry.is_emergency,
        requires_human_review=entry.requires_human_review,
        abstained=assessment.abstained if assessment else False,
        is_overridden=assessment.is_overridden if assessment else False,
        queued_at=entry.queued_at,
        waiting_seconds=waiting_sec,
        assessment_started_at=entry.assessment_started_at,
        consultation_started_at=entry.consultation_started_at,
        completed_at=entry.completed_at,
    )


def get_ordered_queue(
    db: Session,
    *,
    include_completed: bool = False,
    department_code: str | None = None,
    priority_level: int | None = None,
    status_filter: str | None = None,
    emergency_only: bool = False,
    search: str | None = None,
) -> list[QueueEntryOut]:
    query = db.query(QueueEntry).options(
        joinedload(QueueEntry.patient),
        joinedload(QueueEntry.department),
        joinedload(QueueEntry.triage_assessment),
    )

    if status_filter:
        query = query.filter(QueueEntry.status == status_filter)
    elif not include_completed:
        query = query.filter(QueueEntry.status != "COMPLETED")

    if priority_level is not None:
        query = query.filter(QueueEntry.priority_level == priority_level)

    if emergency_only:
        query = query.filter(QueueEntry.is_emergency.is_(True))

    entries = query.all()

    if department_code:
        entries = [e for e in entries if e.department and e.department.code == department_code]

    if search:
        term = search.strip().lower()
        entries = [
            e
            for e in entries
            if term in e.patient.patient_uid.lower()
            or term in e.patient.full_name.lower()
            or term in e.patient.chief_complaint.lower()
        ]

    # Deterministic Priority + Strict FIFO ordering within the same priority:
    # 1. Active vs Completed (Completed at bottom if included)
    # 2. Emergency flag first
    # 3. Priority level (1 highest -> 5 lowest)
    # 4. Requires immediate human review (abstention/override)
    # 5. FIFO by queued_at ascending, then id ascending
    entries.sort(
        key=lambda e: (
            1 if e.status == "COMPLETED" else 0,
            0 if e.is_emergency else 1,
            e.priority_level,
            0 if e.requires_human_review else 1,
            e.queued_at.timestamp() if e.queued_at else 0.0,
            e.id,
        )
    )

    now = datetime.now(timezone.utc)
    return [serialize_queue_entry(e, now=now) for e in entries]


def update_queue_status(
    db: Session,
    *,
    entry: QueueEntry,
    new_status: str,
    actor: User | None,
    note: str | None = None,
) -> QueueEntryOut:
    now = datetime.now(timezone.utc)
    prev_status = entry.status
    entry.status = new_status

    patient = entry.patient
    if new_status == "UNDER_ASSESSMENT":
        if entry.assessment_started_at is None:
            entry.assessment_started_at = now
        patient.registration_status = "UNDER_ASSESSMENT"
    elif new_status == "IN_CONSULTATION":
        if entry.consultation_started_at is None:
            entry.consultation_started_at = now
        patient.registration_status = "IN_CONSULTATION"
    elif new_status == "COMPLETED":
        entry.completed_at = now
        patient.registration_status = "COMPLETED"
    elif new_status == "WAITING":
        patient.registration_status = "ASSESSED"

    record_audit(
        db,
        action="QUEUE_STATUS_UPDATED",
        resource_type="queue_entry",
        resource_id=entry.id,
        actor=actor,
        details={
            "patient_uid": patient.patient_uid,
            "previous_status": prev_status,
            "new_status": new_status,
            "note": note,
        },
    )
    db.commit()
    db.refresh(entry)
    return serialize_queue_entry(entry)
