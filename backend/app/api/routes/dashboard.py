from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session, joinedload

from app.api.deps import require_roles
from app.core.database import get_db
from app.models.clinical_rule import ClinicalRule
from app.models.department import Department
from app.models.emergency_alert import EmergencyAlert
from app.models.patient import Patient
from app.models.queue_entry import QueueEntry
from app.models.triage_assessment import TriageAssessment
from app.models.user import User
from app.schemas.analytics import (
    DashboardSummaryOut,
    DepartmentCount,
    RecentRegistrationItem,
    TriageLevelCount,
)
from app.services.patient_service import TRIAGE_LABELS

router = APIRouter(prefix="/api", tags=["dashboard"])


@router.get("/departments")
def list_departments(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "nurse")),
) -> list[dict]:
    depts = db.query(Department).filter(Department.is_active.is_(True)).order_by(Department.id.asc()).all()
    return [
        {
            "id": d.id,
            "code": d.code,
            "name": d.name,
            "description": d.description,
            "floor_location": d.floor_location,
            "is_emergency_capable": d.is_emergency_capable,
            "active_doctors": d.active_doctors,
        }
        for d in depts
    ]


@router.get("/dashboard/summary", response_model=DashboardSummaryOut)
def get_dashboard_summary(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "nurse")),
) -> DashboardSummaryOut:
    now = datetime.now(timezone.utc)
    start_of_today = now.replace(hour=0, minute=0, second=0, microsecond=0)

    patients = (
        db.query(Patient)
        .options(joinedload(Patient.assessments).joinedload(TriageAssessment.recommended_department))
        .order_by(Patient.created_at.desc())
        .all()
    )

    total_today = 0
    for p in patients:
        created = p.created_at if p.created_at.tzinfo else p.created_at.replace(tzinfo=timezone.utc)
        if created >= start_of_today:
            total_today += 1

    queue_entries = (
        db.query(QueueEntry)
        .options(joinedload(QueueEntry.department), joinedload(QueueEntry.triage_assessment))
        .all()
    )
    patients_waiting = sum(1 for q in queue_entries if q.status == "WAITING")
    under_assessment = sum(
        1 for q in queue_entries if q.status == "UNDER_ASSESSMENT"
    ) + sum(1 for p in patients if p.registration_status == "REGISTERED")
    emergency_patients = sum(
        1 for q in queue_entries if q.status != "COMPLETED" and (q.is_emergency or q.priority_level <= 2)
    )

    assessments = (
        db.query(TriageAssessment)
        .options(joinedload(TriageAssessment.recommended_department))
        .all()
    )
    completed_assessments = len(assessments)
    abstained_count = sum(1 for a in assessments if a.abstained)

    durations = [a.assessment_duration_ms for a in assessments if a.assessment_duration_ms is not None]
    avg_triage_sec = round(sum(durations) / len(durations) / 1000.0, 2) if durations else None

    # Department distribution from completed assessments
    dept_counts: dict[str, DepartmentCount] = {}
    for d in db.query(Department).order_by(Department.id.asc()).all():
        dept_counts[d.code] = DepartmentCount(department_code=d.code, department_name=d.name, count=0)
    for a in assessments:
        if a.recommended_department:
            code = a.recommended_department.code
            if code in dept_counts:
                dept_counts[code].count += 1

    # Triage level distribution
    level_counts = {
        lvl: TriageLevelCount(triage_level=lvl, label=TRIAGE_LABELS[lvl], count=0)
        for lvl in range(1, 6)
    }
    for a in assessments:
        if a.final_triage_level in level_counts:
            level_counts[a.final_triage_level].count += 1

    recent_items: list[RecentRegistrationItem] = []
    for p in patients[:8]:
        latest = p.assessments[0] if p.assessments else None
        recent_items.append(
            RecentRegistrationItem(
                id=p.id,
                patient_uid=p.patient_uid,
                full_name=p.full_name,
                age=p.age,
                sex=p.sex,
                chief_complaint=p.chief_complaint,
                registration_status=p.registration_status,
                triage_level=latest.final_triage_level if latest else None,
                department_name=(
                    latest.recommended_department.name
                    if latest and latest.recommended_department
                    else None
                ),
                abstained=latest.abstained if latest else False,
                is_overridden=latest.is_overridden if latest else False,
                created_at=p.created_at,
            )
        )

    active_alerts_count = (
        db.query(EmergencyAlert).filter(EmergencyAlert.status.in_(["ACTIVE", "ACKNOWLEDGED"])).count()
    )

    has_dev_rules = (
        db.query(ClinicalRule)
        .filter(ClinicalRule.is_active.is_(True), ClinicalRule.source_tag == "DEV_ONLY_UNVALIDATED")
        .count()
        > 0
    )
    banner = (
        "DEVELOPMENT MODE — Active clinical rules & ML outputs are UNVALIDATED synthetic placeholders awaiting official clinical primer."
        if has_dev_rules
        else "OFFICIAL RULES ACTIVE — ML outputs remain decision-support only; clinician judgment governs care."
    )

    return DashboardSummaryOut(
        total_patients_today=total_today,
        total_patients_all_time=len(patients),
        patients_waiting=patients_waiting,
        emergency_patients=emergency_patients,
        patients_under_assessment=under_assessment,
        completed_assessments=completed_assessments,
        abstained_count=abstained_count,
        average_triage_time_seconds=avg_triage_sec,
        department_distribution=list(dept_counts.values()),
        triage_level_distribution=list(level_counts.values()),
        recent_registrations=recent_items,
        active_emergency_alerts_count=active_alerts_count,
        validation_banner=banner,
    )
