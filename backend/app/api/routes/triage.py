from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.api.deps import require_roles
from app.core.database import get_db
from app.models.clinical_rule import ClinicalRule
from app.models.patient import Patient
from app.models.triage_assessment import TriageAssessment
from app.models.user import User
from app.schemas.triage import TriggeredRuleDetail, TriageAssessmentOut, TriageAssessmentRequest
from app.services.queue_service import broadcast_queue_event
from app.services.triage_engine import UNVALIDATED_DISCLAIMER, run_and_persist_triage

router = APIRouter(prefix="/api/triage", tags=["triage"])


def _serialize_assessment(a: TriageAssessment, db: Session) -> TriageAssessmentOut:
    rule_codes = a.triggered_rule_codes or []
    rules_map = {
        r.rule_code: r
        for r in db.query(ClinicalRule).filter(ClinicalRule.rule_code.in_(rule_codes)).all()
    } if rule_codes else {}

    rule_details = [
        TriggeredRuleDetail(
            rule_code=code,
            name=rules_map[code].name if code in rules_map else code,
            category=rules_map[code].category if code in rules_map else "CLINICAL_RULE",
            action=rules_map[code].action if code in rules_map else "OVERRIDE_EMERGENCY",
            target_level=rules_map[code].target_level if code in rules_map else a.final_triage_level,
            target_department_code=rules_map[code].target_department_code if code in rules_map else None,
            source_tag=rules_map[code].source_tag if code in rules_map else a.validation_status,
            reason=rules_map[code].description if code in rules_map else "Rule triggered during assessment.",
        )
        for code in rule_codes
    ]

    disclaimer = (
        UNVALIDATED_DISCLAIMER
        if a.validation_status != "OFFICIAL_CLINICAL_PRIMER"
        else "Official clinical rules active; ML predictions remain advisory."
    )

    return TriageAssessmentOut(
        id=a.id,
        patient_id=a.patient_id,
        patient_uid=a.patient.patient_uid,
        patient_name=a.patient.full_name,
        vital_sign_id=a.vital_sign_id,
        triage_level=a.final_triage_level,
        triage_label=a.triage_label,
        recommended_department_id=a.recommended_department_id,
        recommended_department_code=a.recommended_department.code if a.recommended_department else None,
        recommended_department_name=a.recommended_department.name if a.recommended_department else None,
        red_flag_symptoms=a.red_flag_symptoms or [],
        clinical_explanation=a.clinical_explanation,
        missing_information=a.missing_information or [],
        invalid_information=a.invalid_information or [],
        model_confidence=a.ml_confidence,
        is_confidence_calibrated=a.is_confidence_calibrated,
        ml_predicted_level=a.ml_predicted_level,
        ml_raw_probabilities=a.ml_raw_probabilities,
        escalation_status=a.escalation_status,
        is_overridden=a.is_overridden,
        override_reason=a.override_reason,
        triggered_rules=rule_details,
        abstained=a.abstained,
        abstention_message=a.abstention_message,
        abstention_reasons=a.abstention_reasons or [],
        validation_status=a.validation_status,
        validation_disclaimer=disclaimer,
        model_version=a.model_version,
        original_complaint=a.patient.original_complaint,
        normalized_complaint=a.patient.normalized_complaint,
        detected_language=a.patient.detected_language,
        assessment_duration_ms=a.assessment_duration_ms,
        assessed_at=a.assessed_at,
    )


@router.post("/assess", response_model=TriageAssessmentOut)
async def assess_patient(
    payload: TriageAssessmentRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "nurse")),
) -> TriageAssessmentOut:
    patient = (
        db.query(Patient)
        .options(joinedload(Patient.vitals))
        .filter(Patient.id == payload.patient_id)
        .first()
    )
    if not patient:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found.")

    result = run_and_persist_triage(
        db,
        patient=patient,
        actor=current_user,
        updated_vitals=payload.updated_vitals,
        override_name=payload.override_name,
        override_complaint=payload.override_complaint,
    )
    await broadcast_queue_event(
        "triage_completed",
        {"patient_uid": patient.patient_uid, "triage_level": result.triage_level, "abstained": result.abstained},
    )
    return result


@router.get("/assessments", response_model=list[TriageAssessmentOut])
def list_assessments(
    limit: int = 50,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "nurse")),
) -> list[TriageAssessmentOut]:
    rows = (
        db.query(TriageAssessment)
        .options(joinedload(TriageAssessment.patient), joinedload(TriageAssessment.recommended_department))
        .order_by(TriageAssessment.assessed_at.desc())
        .limit(min(limit, 200))
        .all()
    )
    return [_serialize_assessment(r, db) for r in rows]


@router.get("/patient/{patient_id}", response_model=list[TriageAssessmentOut])
def get_patient_assessments(
    patient_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "nurse")),
) -> list[TriageAssessmentOut]:
    rows = (
        db.query(TriageAssessment)
        .options(joinedload(TriageAssessment.patient), joinedload(TriageAssessment.recommended_department))
        .filter(TriageAssessment.patient_id == patient_id)
        .order_by(TriageAssessment.assessed_at.desc())
        .all()
    )
    return [_serialize_assessment(r, db) for r in rows]
