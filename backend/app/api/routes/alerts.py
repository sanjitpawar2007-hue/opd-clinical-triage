from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.api.deps import require_roles
from app.core.database import get_db
from app.models.emergency_alert import EmergencyAlert
from app.models.user import User
from app.schemas.alerts import AlertAcknowledgeRequest, AlertResolveRequest, EmergencyAlertOut
from app.services.audit_service import record_audit
from app.services.queue_service import broadcast_queue_event

router = APIRouter(prefix="/api/alerts", tags=["alerts"])


def _serialize_alert(alert: EmergencyAlert, db: Session) -> EmergencyAlertOut:
    ack_name = None
    res_name = None
    if alert.acknowledged_by_id:
        u = db.query(User).filter(User.id == alert.acknowledged_by_id).first()
        ack_name = u.full_name if u else None
    if alert.resolved_by_id:
        u = db.query(User).filter(User.id == alert.resolved_by_id).first()
        res_name = u.full_name if u else None

    return EmergencyAlertOut(
        id=alert.id,
        patient_id=alert.patient_id,
        patient_uid=alert.patient.patient_uid,
        patient_name=alert.patient.full_name,
        triage_assessment_id=alert.triage_assessment_id,
        severity=alert.severity,
        title=alert.title,
        message=alert.message,
        triggered_rules=alert.triggered_rules or [],
        status=alert.status,
        requires_clinical_action=alert.requires_clinical_action,
        clinical_action_taken=alert.clinical_action_taken,
        resolution_notes=alert.resolution_notes,
        acknowledged_by_name=ack_name,
        acknowledged_at=alert.acknowledged_at,
        resolved_by_name=res_name,
        resolved_at=alert.resolved_at,
        created_at=alert.created_at,
    )


@router.get("", response_model=list[EmergencyAlertOut])
def list_alerts(
    status_filter: str | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "nurse")),
) -> list[EmergencyAlertOut]:
    query = db.query(EmergencyAlert).options(joinedload(EmergencyAlert.patient)).order_by(EmergencyAlert.created_at.desc())
    if status_filter:
        query = query.filter(EmergencyAlert.status == status_filter)
    return [_serialize_alert(a, db) for a in query.all()]


@router.post("/{alert_id}/acknowledge", response_model=EmergencyAlertOut)
async def acknowledge_alert(
    alert_id: int,
    payload: AlertAcknowledgeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "nurse")),
) -> EmergencyAlertOut:
    alert = (
        db.query(EmergencyAlert)
        .options(joinedload(EmergencyAlert.patient))
        .filter(EmergencyAlert.id == alert_id)
        .first()
    )
    if not alert:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency alert not found.")
    if alert.status == "RESOLVED":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Alert is already clinically resolved.")

    alert.status = "ACKNOWLEDGED"
    alert.acknowledged_by_id = current_user.id
    alert.acknowledged_at = datetime.now(timezone.utc)
    record_audit(
        db,
        action="EMERGENCY_ALERT_ACKNOWLEDGED",
        resource_type="emergency_alert",
        resource_id=alert.id,
        actor=current_user,
        details={"patient_uid": alert.patient.patient_uid, "note": payload.note},
    )
    db.commit()
    db.refresh(alert)
    await broadcast_queue_event("alert_acknowledged", {"alert_id": alert.id})
    return _serialize_alert(alert, db)


@router.post("/{alert_id}/resolve", response_model=EmergencyAlertOut)
async def resolve_alert_with_clinical_action(
    alert_id: int,
    payload: AlertResolveRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "nurse")),
) -> EmergencyAlertOut:
    """Resolve an emergency alert ONLY with an explicit authorized clinical action and notes."""
    alert = (
        db.query(EmergencyAlert)
        .options(joinedload(EmergencyAlert.patient))
        .filter(EmergencyAlert.id == alert_id)
        .first()
    )
    if not alert:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency alert not found.")

    now = datetime.now(timezone.utc)
    if alert.acknowledged_by_id is None:
        alert.acknowledged_by_id = current_user.id
        alert.acknowledged_at = now
    alert.status = "RESOLVED"
    alert.clinical_action_taken = payload.clinical_action_taken
    alert.resolution_notes = payload.resolution_notes.strip()
    alert.resolved_by_id = current_user.id
    alert.resolved_at = now

    record_audit(
        db,
        action="EMERGENCY_ALERT_RESOLVED_WITH_CLINICAL_ACTION",
        resource_type="emergency_alert",
        resource_id=alert.id,
        actor=current_user,
        details={
            "patient_uid": alert.patient.patient_uid,
            "clinical_action_taken": payload.clinical_action_taken,
            "resolution_notes": payload.resolution_notes,
        },
    )
    db.commit()
    db.refresh(alert)
    await broadcast_queue_event("alert_resolved", {"alert_id": alert.id})
    return _serialize_alert(alert, db)
