from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.api.deps import require_roles
from app.core.database import get_db
from app.models.queue_entry import QueueEntry
from app.models.user import User
from app.schemas.queue import QueueEntryOut, QueueStatusUpdateRequest
from app.services.queue_service import broadcast_queue_event, get_ordered_queue, update_queue_status

router = APIRouter(prefix="/api/queue", tags=["queue"])


@router.get("", response_model=list[QueueEntryOut])
def list_queue(
    include_completed: bool = Query(default=False),
    department_code: str | None = Query(default=None),
    priority_level: int | None = Query(default=None, ge=1, le=5),
    status_filter: str | None = Query(default=None, alias="status"),
    emergency_only: bool = Query(default=False),
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "nurse")),
) -> list[QueueEntryOut]:
    return get_ordered_queue(
        db,
        include_completed=include_completed,
        department_code=department_code,
        priority_level=priority_level,
        status_filter=status_filter,
        emergency_only=emergency_only,
        search=search,
    )


@router.patch("/{entry_id}/status", response_model=QueueEntryOut)
async def change_queue_status(
    entry_id: int,
    payload: QueueStatusUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "nurse")),
) -> QueueEntryOut:
    entry = (
        db.query(QueueEntry)
        .options(
            joinedload(QueueEntry.patient),
            joinedload(QueueEntry.department),
            joinedload(QueueEntry.triage_assessment),
        )
        .filter(QueueEntry.id == entry_id)
        .first()
    )
    if not entry:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Queue entry not found.")

    updated = update_queue_status(
        db,
        entry=entry,
        new_status=payload.status,
        actor=current_user,
        note=payload.note,
    )
    await broadcast_queue_event(
        "queue_status_updated",
        {"entry_id": entry_id, "status": payload.status, "patient_uid": updated.patient_uid},
    )
    return updated
