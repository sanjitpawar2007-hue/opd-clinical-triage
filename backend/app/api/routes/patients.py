from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.api.deps import require_roles
from app.core.database import get_db
from app.models.patient import Patient
from app.models.triage_assessment import TriageAssessment
from app.models.user import User
from app.schemas.patient import (
    PatientCreate,
    PatientListItem,
    PatientUpdate,
    VitalSignInput,
    VitalValidationSummary,
)
from app.services.patient_service import (
    register_patient,
    serialize_patient_item,
    update_patient_before_assessment,
    validate_vitals,
)

router = APIRouter(prefix="/api/patients", tags=["patients"])


@router.post("/validate-vitals", response_model=VitalValidationSummary)
def check_vitals(
    payload: VitalSignInput,
    _: User = Depends(require_roles("admin", "nurse")),
) -> VitalValidationSummary:
    """Validate vital signs before submission to surface missing or implausible warnings."""
    return validate_vitals(payload)


@router.get("", response_model=list[PatientListItem])
def list_patients(
    search: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "nurse")),
) -> list[PatientListItem]:
    query = (
        db.query(Patient)
        .options(
            joinedload(Patient.vitals),
            joinedload(Patient.assessments).joinedload(TriageAssessment.recommended_department),
        )
        .order_by(Patient.created_at.desc())
    )
    if status_filter:
        query = query.filter(Patient.registration_status == status_filter)
    patients = query.all()
    if search:
        term = search.strip().lower()
        patients = [
            p
            for p in patients
            if term in p.patient_uid.lower()
            or term in p.full_name.lower()
            or term in p.chief_complaint.lower()
        ]
    return [serialize_patient_item(p) for p in patients]


@router.post("", response_model=PatientListItem, status_code=status.HTTP_201_CREATED)
def create_patient(
    payload: PatientCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "nurse")),
) -> PatientListItem:
    patient = register_patient(db, payload, actor=current_user)
    db.refresh(patient)
    return serialize_patient_item(patient)


@router.get("/{patient_id}", response_model=PatientListItem)
def get_patient(
    patient_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "nurse")),
) -> PatientListItem:
    patient = (
        db.query(Patient)
        .options(
            joinedload(Patient.vitals),
            joinedload(Patient.assessments).joinedload(TriageAssessment.recommended_department),
        )
        .filter(Patient.id == patient_id)
        .first()
    )
    if not patient:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found.")
    return serialize_patient_item(patient)


@router.patch("/{patient_id}", response_model=PatientListItem)
def edit_patient_before_assessment(
    patient_id: int,
    payload: PatientUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "nurse")),
) -> PatientListItem:
    patient = (
        db.query(Patient)
        .options(joinedload(Patient.assessments), joinedload(Patient.vitals))
        .filter(Patient.id == patient_id)
        .first()
    )
    if not patient:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found.")
    try:
        updated = update_patient_before_assessment(db, patient, payload, actor=current_user)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    return serialize_patient_item(updated)
