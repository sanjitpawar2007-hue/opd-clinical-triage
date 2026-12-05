from datetime import datetime, timezone
import secrets
from sqlalchemy.orm import Session

from app.models.patient import Patient
from app.models.user import User
from app.models.vital_sign import VitalSign
from app.schemas.patient import (
    PatientCreate,
    PatientListItem,
    PatientUpdate,
    VitalSignInput,
    VitalSignOut,
    VitalValidationSummary,
)
from app.services.audit_service import record_audit
from app.services.multilingual import detect_language_and_normalize

TRIAGE_LABELS: dict[int, str] = {
    1: "Level 1 — Resuscitation (Dev Scale)",
    2: "Level 2 — Emergent (Dev Scale)",
    3: "Level 3 — Urgent (Dev Scale)",
    4: "Level 4 — Less Urgent (Dev Scale)",
    5: "Level 5 — Non-Urgent (Dev Scale)",
}


def convert_temperature_to_celsius(temp: float | None, unit: str = "C") -> float | None:
    if temp is None:
        return None
    if unit.upper() == "F":
        return round((temp - 32.0) * 5.0 / 9.0, 2)
    return round(float(temp), 2)


def validate_vitals(vitals: VitalSignInput | VitalSign) -> VitalValidationSummary:
    """Validate physiological plausibility and detect missing core vitals."""
    missing: list[str] = []
    invalid: list[str] = []
    warnings: list[str] = []

    if isinstance(vitals, VitalSignInput):
        sbp = vitals.systolic_bp
        dbp = vitals.diastolic_bp
        hr = vitals.pulse_rate
        temp_c = convert_temperature_to_celsius(vitals.temperature, vitals.temperature_unit)
        spo2 = vitals.spo2
    else:
        sbp = vitals.systolic_bp
        dbp = vitals.diastolic_bp
        hr = vitals.pulse_rate
        temp_c = vitals.temperature_c
        spo2 = vitals.spo2

    if sbp is None:
        missing.append("systolic_bp")
    elif sbp < 30 or sbp > 300:
        invalid.append("systolic_bp")
        warnings.append(f"Systolic BP ({sbp} mmHg) is outside plausible physiological bounds (30–300).")

    if dbp is None:
        missing.append("diastolic_bp")
    elif dbp < 20 or dbp > 200:
        invalid.append("diastolic_bp")
        warnings.append(f"Diastolic BP ({dbp} mmHg) is outside plausible physiological bounds (20–200).")

    if sbp is not None and dbp is not None and sbp <= dbp:
        if "systolic_bp" not in invalid:
            invalid.append("bp_inversion")
        warnings.append(f"Systolic BP ({sbp}) must be greater than Diastolic BP ({dbp}).")

    if hr is None:
        missing.append("pulse_rate")
    elif hr < 20 or hr > 280:
        invalid.append("pulse_rate")
        warnings.append(f"Pulse rate ({hr} bpm) is outside plausible physiological bounds (20–280).")

    if temp_c is None:
        missing.append("temperature_c")
    elif temp_c < 25.0 or temp_c > 45.0:
        invalid.append("temperature_c")
        warnings.append(f"Temperature ({temp_c} °C) is outside plausible physiological bounds (25–45 °C).")

    if spo2 is None:
        missing.append("spo2")
    elif spo2 < 20.0 or spo2 > 100.0:
        invalid.append("spo2")
        warnings.append(f"SpO2 ({spo2}%) is outside plausible physiological bounds (20–100%).")

    if missing:
        warnings.append(
            f"Missing vitals ({', '.join(missing)}): AI triage may escalate or abstain for nurse review."
        )

    return VitalValidationSummary(
        missing_vitals=missing,
        invalid_vitals=invalid,
        warnings=warnings,
        has_missing_essential_vitals=len(missing) >= 2 or "spo2" in missing or "systolic_bp" in missing,
        has_invalid_vitals=len(invalid) > 0,
    )


def generate_unique_patient_uid(db: Session) -> str:
    date_part = datetime.now(timezone.utc).strftime("%Y%m%d")
    for _ in range(10):
        suffix = secrets.token_hex(2).upper()
        candidate = f"OPD-{date_part}-{suffix}"
        exists = db.query(Patient.id).filter(Patient.patient_uid == candidate).first()
        if not exists:
            return candidate
    return f"OPD-{date_part}-{secrets.token_hex(4).upper()}"


def register_patient(db: Session, payload: PatientCreate, actor: User | None) -> Patient:
    uid = generate_unique_patient_uid(db)
    ml_text = detect_language_and_normalize(payload.chief_complaint, payload.declared_language)

    patient = Patient(
        patient_uid=uid,
        full_name=payload.full_name.strip(),
        is_anonymized=payload.is_anonymized,
        age=payload.age,
        sex=payload.sex,
        chief_complaint=payload.chief_complaint.strip(),
        original_complaint=ml_text.original_complaint,
        normalized_complaint=ml_text.normalized_complaint,
        detected_language=ml_text.detected_language,
        declared_language=payload.declared_language,
        known_conditions=[c.strip() for c in payload.known_conditions if c.strip()],
        medications=[m.strip() for m in payload.medications if m.strip()],
        registration_status="REGISTERED",
        is_demo_synthetic=False,
        registered_by_id=actor.id if actor else None,
    )
    db.add(patient)
    db.flush()

    val = validate_vitals(payload.vitals)
    temp_c = convert_temperature_to_celsius(payload.vitals.temperature, payload.vitals.temperature_unit)
    vital = VitalSign(
        patient_id=patient.id,
        systolic_bp=payload.vitals.systolic_bp,
        diastolic_bp=payload.vitals.diastolic_bp,
        pulse_rate=payload.vitals.pulse_rate,
        temperature_c=temp_c,
        spo2=payload.vitals.spo2,
        missing_vitals=val.missing_vitals,
        invalid_vitals=val.invalid_vitals,
        recorded_by_id=actor.id if actor else None,
    )
    db.add(vital)
    db.flush()

    record_audit(
        db,
        action="PATIENT_REGISTERED",
        resource_type="patient",
        resource_id=patient.patient_uid,
        actor=actor,
        details={
            "patient_id": patient.id,
            "detected_language": ml_text.detected_language,
            "missing_vitals": val.missing_vitals,
            "invalid_vitals": val.invalid_vitals,
        },
    )
    db.commit()
    db.refresh(patient)
    return patient


def update_patient_before_assessment(db: Session, patient: Patient, payload: PatientUpdate, actor: User | None) -> Patient:
    if patient.assessments:
        raise ValueError("Patient already has a completed triage assessment and cannot be edited via pre-assessment intake.")

    if payload.full_name is not None:
        patient.full_name = payload.full_name.strip()
    if payload.is_anonymized is not None:
        patient.is_anonymized = payload.is_anonymized
    if payload.age is not None:
        patient.age = payload.age
    if payload.sex is not None:
        patient.sex = payload.sex
    if payload.declared_language is not None:
        patient.declared_language = payload.declared_language
    if payload.chief_complaint is not None:
        lang = payload.declared_language or patient.declared_language
        ml_text = detect_language_and_normalize(payload.chief_complaint, lang)
        patient.chief_complaint = payload.chief_complaint.strip()
        patient.original_complaint = ml_text.original_complaint
        patient.normalized_complaint = ml_text.normalized_complaint
        patient.detected_language = ml_text.detected_language
    if payload.known_conditions is not None:
        patient.known_conditions = [c.strip() for c in payload.known_conditions if c.strip()]
    if payload.medications is not None:
        patient.medications = [m.strip() for m in payload.medications if m.strip()]

    if payload.vitals is not None:
        val = validate_vitals(payload.vitals)
        temp_c = convert_temperature_to_celsius(payload.vitals.temperature, payload.vitals.temperature_unit)
        vital = VitalSign(
            patient_id=patient.id,
            systolic_bp=payload.vitals.systolic_bp,
            diastolic_bp=payload.vitals.diastolic_bp,
            pulse_rate=payload.vitals.pulse_rate,
            temperature_c=temp_c,
            spo2=payload.vitals.spo2,
            missing_vitals=val.missing_vitals,
            invalid_vitals=val.invalid_vitals,
            recorded_by_id=actor.id if actor else None,
        )
        db.add(vital)

    record_audit(
        db,
        action="PATIENT_UPDATED_PRE_ASSESSMENT",
        resource_type="patient",
        resource_id=patient.patient_uid,
        actor=actor,
        details={"patient_id": patient.id},
    )
    db.commit()
    db.refresh(patient)
    return patient


def serialize_patient_item(patient: Patient) -> PatientListItem:
    latest_vital = patient.vitals[0] if patient.vitals else None
    latest_assessment = patient.assessments[0] if patient.assessments else None

    vital_out = VitalSignOut.model_validate(latest_vital) if latest_vital else None
    val_summary = validate_vitals(latest_vital) if latest_vital else validate_vitals(VitalSignInput())

    return PatientListItem(
        id=patient.id,
        patient_uid=patient.patient_uid,
        full_name=patient.full_name,
        is_anonymized=patient.is_anonymized,
        age=patient.age,
        sex=patient.sex,
        chief_complaint=patient.chief_complaint,
        original_complaint=patient.original_complaint,
        normalized_complaint=patient.normalized_complaint,
        detected_language=patient.detected_language,
        declared_language=patient.declared_language,
        known_conditions=patient.known_conditions or [],
        medications=patient.medications or [],
        registration_status=patient.registration_status,
        is_demo_synthetic=patient.is_demo_synthetic,
        created_at=patient.created_at,
        updated_at=patient.updated_at,
        latest_vitals=vital_out,
        vital_validation=val_summary,
        latest_triage_level=latest_assessment.final_triage_level if latest_assessment else None,
        latest_triage_label=latest_assessment.triage_label if latest_assessment else None,
        latest_department=(
            latest_assessment.recommended_department.name
            if latest_assessment and latest_assessment.recommended_department
            else None
        ),
        latest_abstained=latest_assessment.abstained if latest_assessment else False,
        latest_overridden=latest_assessment.is_overridden if latest_assessment else False,
        can_edit_before_assessment=len(patient.assessments) == 0,
    )
