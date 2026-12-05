"""Independent AI Triage Engine Orchestrator.

Implements the explicit 9-step safety-first triage pipeline:
1. Validate patient data.
2. Detect missing or invalid vitals.
3. Execute deterministic emergency safety rules.
4. Process free-text patient complaints (preserving original text).
5. Run ML triage classification.
6. Recommend an appropriate department.
7. Identify red-flag symptoms.
8. Apply safety escalation & abstention ("Cannot safely assess — send to nurse now.").
9. Return and persist structured triage output, alerts, queue entry, and audit trail.
"""

from dataclasses import dataclass
import time
from sqlalchemy.orm import Session

from app.models.department import Department
from app.models.emergency_alert import EmergencyAlert
from app.models.patient import Patient
from app.models.queue_entry import QueueEntry
from app.models.system_setting import SystemSetting
from app.models.triage_assessment import TriageAssessment
from app.models.user import User
from app.models.vital_sign import VitalSign
from app.schemas.patient import VitalSignInput
from app.schemas.triage import TriageAssessmentOut
from app.services.audit_service import record_audit
from app.services.ml_model import predict_triage_ml
from app.services.multilingual import detect_language_and_normalize
from app.services.patient_service import (
    TRIAGE_LABELS,
    convert_temperature_to_celsius,
    validate_vitals,
)
from app.services.rule_engine import evaluate_clinical_rules, load_active_rules

ABSTENTION_EXACT_MESSAGE = "Cannot safely assess — send to nurse now."
DEFAULT_CONFIDENCE_THRESHOLD = 0.45

UNVALIDATED_DISCLAIMER = (
    "DEVELOPMENT / UNVALIDATED OUTPUT: Clinical rules and ML classifier were built on synthetic "
    "development placeholders because no official hospital triage scale or domain primer was supplied. "
    "Do not treat model probability as a clinically validated confidence score."
)


@dataclass
class PurePipelineResult:
    ml_predicted_level: int | None
    ml_raw_probabilities: dict[str, float] | None
    ml_confidence: float | None
    is_confidence_calibrated: bool
    final_triage_level: int | None
    triage_label: str
    recommended_department_code: str
    red_flag_symptoms: list[str]
    clinical_explanation: str
    missing_information: list[str]
    invalid_information: list[str]
    escalation_status: str
    is_overridden: bool
    override_reason: str | None
    triggered_rules: list
    abstained: bool
    abstention_message: str | None
    abstention_reasons: list[str]
    validation_status: str
    validation_disclaimer: str
    model_version: str
    detected_language: str
    original_complaint: str
    normalized_complaint: str
    assessment_duration_ms: int


def get_abstention_threshold(db: Session) -> float:
    setting = db.query(SystemSetting).filter(SystemSetting.key == "triage_policy").first()
    if setting and isinstance(setting.value_json, dict):
        return float(setting.value_json.get("abstention_confidence_threshold", DEFAULT_CONFIDENCE_THRESHOLD))
    return DEFAULT_CONFIDENCE_THRESHOLD


def execute_triage_pipeline(
    *,
    db: Session,
    age: int,
    sex: str,
    complaint_text: str,
    declared_language: str,
    known_conditions: list[str],
    systolic_bp: int | None,
    diastolic_bp: int | None,
    pulse_rate: int | None,
    temperature_c: float | None,
    spo2: float | None,
    confidence_threshold: float | None = None,
) -> PurePipelineResult:
    """Pure 9-step pipeline callable for both live patient triage and leak-free offline evaluation."""
    t_start = time.perf_counter()
    threshold = confidence_threshold if confidence_threshold is not None else get_abstention_threshold(db)

    # Step 1 & 2: Validate patient data & detect missing / invalid vitals
    vital_in = VitalSignInput(
        systolic_bp=systolic_bp,
        diastolic_bp=diastolic_bp,
        pulse_rate=pulse_rate,
        temperature=temperature_c,
        temperature_unit="C",
        spo2=spo2,
    )
    vital_summary = validate_vitals(vital_in)

    # Step 4 (also needed before rules so multilingual red flags work on both original & normalized text):
    ml_text = detect_language_and_normalize(complaint_text, declared_language)

    # Step 3: Execute deterministic emergency safety rules
    active_rules = load_active_rules(db)
    rule_eval = evaluate_clinical_rules(
        rules=active_rules,
        vitals_dict={
            "systolic_bp": systolic_bp,
            "diastolic_bp": diastolic_bp,
            "pulse_rate": pulse_rate,
            "temperature_c": temperature_c,
            "spo2": spo2,
        },
        missing_vitals=vital_summary.missing_vitals,
        invalid_vitals=vital_summary.invalid_vitals,
        combined_complaint_text=f"{ml_text.original_complaint} {ml_text.normalized_complaint}",
    )

    # Step 5: Run ML triage classification (for non-corrupted vitals or diagnostic trace)
    ml_pred = predict_triage_ml(
        normalized_text=ml_text.normalized_complaint,
        age=age,
        sex=sex,
        systolic_bp=None if "systolic_bp" in vital_summary.invalid_vitals else systolic_bp,
        diastolic_bp=None if "diastolic_bp" in vital_summary.invalid_vitals else diastolic_bp,
        pulse_rate=None if "pulse_rate" in vital_summary.invalid_vitals else pulse_rate,
        temperature_c=None if "temperature_c" in vital_summary.invalid_vitals else temperature_c,
        spo2=None if "spo2" in vital_summary.invalid_vitals else spo2,
        num_conditions=len(known_conditions),
        missing_vital_count=len(vital_summary.missing_vitals),
    )

    # Step 6 & 7: Department recommendation & red-flag symptoms (with demographic & anatomical validity)
    def _is_dept_allowed(dept_code: str) -> bool:
        if dept_code == "GYN" and sex == "Male":
            return False
        if dept_code == "PEDS" and age > 17:
            return False
        return True

    def _select_department() -> str:
        if rule_eval.forced_department_code and _is_dept_allowed(rule_eval.forced_department_code):
            return rule_eval.forced_department_code

        text_lc = f"{ml_text.original_complaint} {ml_text.normalized_complaint}".lower()
        anatomical_cues: list[tuple[tuple[str, ...], str]] = [
            (("waist", "lower back", "back pain", "spine", "hip", "knee", "ankle", "shoulder", "joint", "fracture", "sprain"), "ORTHO"),
            (("stomach", "abdom", "gastric", "acidity", "heartburn", "constipation", "bloat", "nausea", "vomit", "diarrhea"), "GASTRO"),
            (("chest pain", "palpitation", "angina", "hypertension"), "CARD"),
            (("asthma", "wheez", "shortness of breath", "dyspnea", "bronch"), "PULM"),
            (("migraine", "vertigo", "seizure", "stroke", "slurred speech", "numbness"), "NEURO"),
        ]
        # Prefer ML recommendation when valid and consistent; exclude invalid sex/age departments
        ml_dept = ml_pred.predicted_department_code
        if _is_dept_allowed(ml_dept):
            for cues, cue_dept in anatomical_cues:
                if any(c in text_lc for c in cues) and ml_dept not in (cue_dept, "EMERG"):
                    return cue_dept
            return ml_dept

        # ML predicted a demographically excluded department (e.g. GYN for Male or PEDS for adult):
        for cues, cue_dept in anatomical_cues:
            if any(c in text_lc for c in cues) and _is_dept_allowed(cue_dept):
                return cue_dept
        ranked = sorted(ml_pred.dept_probabilities.items(), key=lambda kv: kv[1], reverse=True)
        for cand_code, _ in ranked:
            if _is_dept_allowed(cand_code):
                return cand_code
        return "GENMED"

    recommended_dept_code = _select_department()
    red_flags = list(rule_eval.red_flag_symptoms)

    # Step 8: Safety escalation & Abstention check
    abstention_reasons = list(rule_eval.abstention_reasons)
    if vital_summary.has_invalid_vitals:
        msg = f"Invalid vital sign values detected: {', '.join(vital_summary.invalid_vitals)}."
        if msg not in abstention_reasons:
            abstention_reasons.append(msg)
    if ml_text.is_ambiguous_or_unintelligible and rule_eval.forced_emergency_level is None:
        abstention_reasons.append(
            "Chief complaint is too brief, ambiguous, or unmapped for safe automated triage."
        )
    if (
        rule_eval.forced_emergency_level is None
        and ml_pred.confidence is not None
        and ml_pred.confidence < threshold
    ):
        abstention_reasons.append(
            f"ML confidence ({ml_pred.confidence:.2f}) is below safety threshold ({threshold:.2f})."
        )
    if ml_pred.confidence is None and rule_eval.forced_emergency_level is None:
        abstention_reasons.append("Model probability is uncalibrated; safety policy requires human review.")

    # Determine if abstention applies vs emergency override
    # CRITICAL SAFETY INVARIANT:
    # A mandatory emergency rule must NEVER be silently downgraded or ignored.
    # If invalid vitals or critical missing data trigger abstention AND an emergency rule triggered,
    # we STILL escalate to Emergency / Nurse review immediately!
    abstained = len(abstention_reasons) > 0
    is_overridden = False
    override_reason: str | None = None
    escalation_status = "NONE"

    final_level: int | None = ml_pred.predicted_level

    if rule_eval.forced_emergency_level is not None:
        if ml_pred.predicted_level > rule_eval.forced_emergency_level:
            is_overridden = True
            override_reason = (
                f"Mandatory safety rule override: ML predicted Level {ml_pred.predicted_level}, "
                f"escalated to Level {rule_eval.forced_emergency_level} by rule(s) "
                f"{', '.join(r.rule_code for r in rule_eval.triggered_rules)}."
            )
        final_level = min(ml_pred.predicted_level, rule_eval.forced_emergency_level)
        escalation_status = (
            "MISSING_VITAL_ESCALATION"
            if rule_eval.has_missing_vital_escalation and not is_overridden
            else "RULE_OVERRIDE_EMERGENCY"
        )

    if abstained:
        # When abstaining, keep emergency escalation level if a critical rule triggered, otherwise None (needs nurse)
        if rule_eval.forced_emergency_level is not None and rule_eval.forced_emergency_level <= 2:
            final_level = rule_eval.forced_emergency_level
            escalation_status = "RULE_OVERRIDE_EMERGENCY"
        else:
            final_level = None
            escalation_status = "ABSTAIN_SEND_TO_NURSE"

    # Build transparent clinical explanation
    explanation_parts: list[str] = [
        f"Language/Text Analysis: {ml_text.translation_notes}",
    ]
    if rule_eval.triggered_rules:
        explanation_parts.append(
            "Safety Rules Triggered: " + "; ".join(f"[{r.rule_code}] {r.reason}" for r in rule_eval.triggered_rules)
        )
    if red_flags:
        explanation_parts.append(f"Red-Flag Symptoms: {', '.join(red_flags)}.")
    if vital_summary.missing_vitals:
        explanation_parts.append(f"Missing Vitals: {', '.join(vital_summary.missing_vitals)}.")
    if vital_summary.invalid_vitals:
        explanation_parts.append(f"Invalid Vitals: {', '.join(vital_summary.invalid_vitals)}.")

    if abstained:
        explanation_parts.append(
            f"ABSTENTION ACTIVATED — '{ABSTENTION_EXACT_MESSAGE}' Reasons: {'; '.join(abstention_reasons)}"
        )
    else:
        dept_note = (
            f"routed to department {recommended_dept_code}"
            if recommended_dept_code == ml_pred.predicted_department_code
            else f"routed to department {recommended_dept_code} via clinical/demographic routing guardrail"
        )
        explanation_parts.append(
            f"ML Model (dev-synthetic) suggested Level {ml_pred.predicted_level} "
            f"(dev probability {ml_pred.confidence if ml_pred.confidence is not None else 'uncalibrated'}); "
            f"{dept_note}."
        )
        if is_overridden and override_reason:
            explanation_parts.append(override_reason)

    triage_label = (
        "Abstained — Immediate Nurse Review"
        if abstained and final_level is None
        else TRIAGE_LABELS.get(final_level or 3, f"Level {final_level}")
    )

    validation_status = (
        "OFFICIAL_CLINICAL_PRIMER" if rule_eval.is_official_ruleset else "DEV_ONLY_UNVALIDATED"
    )
    disclaimer = (
        "Official clinical rules active; ML predictions remain advisory."
        if rule_eval.is_official_ruleset
        else UNVALIDATED_DISCLAIMER
    )

    duration_ms = max(1, int((time.perf_counter() - t_start) * 1000))

    return PurePipelineResult(
        ml_predicted_level=ml_pred.predicted_level,
        ml_raw_probabilities=ml_pred.raw_probabilities,
        ml_confidence=ml_pred.confidence,
        is_confidence_calibrated=ml_pred.is_confidence_calibrated,
        final_triage_level=final_level,
        triage_label=triage_label,
        recommended_department_code=recommended_dept_code,
        red_flag_symptoms=red_flags,
        clinical_explanation=" ".join(explanation_parts),
        missing_information=vital_summary.missing_vitals,
        invalid_information=vital_summary.invalid_vitals,
        escalation_status=escalation_status,
        is_overridden=is_overridden,
        override_reason=override_reason,
        triggered_rules=rule_eval.triggered_rules,
        abstained=abstained,
        abstention_message=ABSTENTION_EXACT_MESSAGE if abstained else None,
        abstention_reasons=abstention_reasons,
        validation_status=validation_status,
        validation_disclaimer=disclaimer,
        model_version=ml_pred.model_version,
        detected_language=ml_text.detected_language,
        original_complaint=ml_text.original_complaint,
        normalized_complaint=ml_text.normalized_complaint,
        assessment_duration_ms=duration_ms,
    )


def run_and_persist_triage(
    db: Session,
    *,
    patient: Patient,
    actor: User | None,
    updated_vitals: VitalSignInput | None = None,
    override_name: str | None = None,
    override_complaint: str | None = None,
) -> TriageAssessmentOut:
    """Execute the 9-step triage pipeline on a registered patient and persist results atomically."""
    if override_name and override_name.strip():
        patient.full_name = override_name.strip()
        patient.is_anonymized = override_name.strip().lower().startswith("anon")

    if override_complaint and override_complaint.strip():
        patient.chief_complaint = override_complaint.strip()
        patient.original_complaint = override_complaint.strip()
        ml_txt = detect_language_and_normalize(override_complaint, patient.declared_language)
        patient.normalized_complaint = ml_txt.normalized_complaint
        patient.detected_language = ml_txt.detected_language

    vital_record: VitalSign | None = patient.vitals[0] if patient.vitals else None
    if updated_vitals is not None:
        val_sum = validate_vitals(updated_vitals)
        temp_c = convert_temperature_to_celsius(updated_vitals.temperature, updated_vitals.temperature_unit)
        vital_record = VitalSign(
            patient_id=patient.id,
            systolic_bp=updated_vitals.systolic_bp,
            diastolic_bp=updated_vitals.diastolic_bp,
            pulse_rate=updated_vitals.pulse_rate,
            temperature_c=temp_c,
            spo2=updated_vitals.spo2,
            missing_vitals=val_sum.missing_vitals,
            invalid_vitals=val_sum.invalid_vitals,
            recorded_by_id=actor.id if actor else None,
        )
        db.add(vital_record)
        db.flush()

    sbp = vital_record.systolic_bp if vital_record else None
    dbp = vital_record.diastolic_bp if vital_record else None
    hr = vital_record.pulse_rate if vital_record else None
    temp_c = vital_record.temperature_c if vital_record else None
    spo2 = vital_record.spo2 if vital_record else None

    pipe = execute_triage_pipeline(
        db=db,
        age=patient.age,
        sex=patient.sex,
        complaint_text=patient.original_complaint,
        declared_language=patient.declared_language,
        known_conditions=patient.known_conditions or [],
        systolic_bp=sbp,
        diastolic_bp=dbp,
        pulse_rate=hr,
        temperature_c=temp_c,
        spo2=spo2,
    )

    dept = (
        db.query(Department).filter(Department.code == pipe.recommended_department_code).first()
        or db.query(Department).filter(Department.code == "GENMED").first()
    )

    assessment = TriageAssessment(
        patient_id=patient.id,
        vital_sign_id=vital_record.id if vital_record else None,
        ml_predicted_level=pipe.ml_predicted_level,
        ml_raw_probabilities=pipe.ml_raw_probabilities,
        ml_confidence=pipe.ml_confidence,
        is_confidence_calibrated=pipe.is_confidence_calibrated,
        final_triage_level=pipe.final_triage_level,
        triage_label=pipe.triage_label,
        recommended_department_id=dept.id if dept else None,
        red_flag_symptoms=pipe.red_flag_symptoms,
        clinical_explanation=pipe.clinical_explanation,
        missing_information=pipe.missing_information,
        invalid_information=pipe.invalid_information,
        escalation_status=pipe.escalation_status,
        is_overridden=pipe.is_overridden,
        override_reason=pipe.override_reason,
        triggered_rule_codes=[r.rule_code for r in pipe.triggered_rules],
        abstained=pipe.abstained,
        abstention_message=pipe.abstention_message,
        abstention_reasons=pipe.abstention_reasons,
        validation_status=pipe.validation_status,
        model_version=pipe.model_version,
        assessment_duration_ms=pipe.assessment_duration_ms,
        assessed_by_id=actor.id if actor else None,
    )
    db.add(assessment)
    db.flush()

    patient.registration_status = "ABSTAINED_NEEDS_NURSE" if pipe.abstained else "ASSESSED"

    # Update or create Live Queue entry automatically after triage
    is_emergency = (pipe.final_triage_level is not None and pipe.final_triage_level <= 2) or pipe.is_overridden
    priority_level = pipe.final_triage_level if pipe.final_triage_level is not None else 1  # Abstentions get top nurse review priority

    queue_entry = db.query(QueueEntry).filter(QueueEntry.patient_id == patient.id).first()
    if queue_entry is None:
        queue_entry = QueueEntry(
            patient_id=patient.id,
            department_id=dept.id if dept else None,
            triage_assessment_id=assessment.id,
            priority_level=priority_level,
            status="WAITING",
            is_emergency=is_emergency,
            requires_human_review=pipe.abstained or pipe.is_overridden,
            queued_at=patient.created_at,  # Preserve original arrival time for fair FIFO within priority!
        )
        db.add(queue_entry)
    else:
        queue_entry.department_id = dept.id if dept else queue_entry.department_id
        queue_entry.triage_assessment_id = assessment.id
        queue_entry.priority_level = priority_level
        queue_entry.is_emergency = is_emergency
        queue_entry.requires_human_review = pipe.abstained or pipe.is_overridden
        if queue_entry.status == "COMPLETED":
            queue_entry.status = "WAITING"

    # Generate non-dismissible Emergency Alert when emergency or override occurs (or abstained with red flag)
    if is_emergency or pipe.abstained:
        severity = "CRITICAL" if (pipe.final_triage_level == 1 or pipe.is_overridden) else "HIGH"
        alert_title = (
            f"EMERGENCY OVERRIDE — {patient.patient_uid}"
            if pipe.is_overridden
            else (
                f"ABSTENTION: IMMEDIATE NURSE REVIEW — {patient.patient_uid}"
                if pipe.abstained
                else f"EMERGENCY LEVEL {pipe.final_triage_level} — {patient.patient_uid}"
            )
        )
        alert = EmergencyAlert(
            patient_id=patient.id,
            triage_assessment_id=assessment.id,
            severity=severity,
            title=alert_title,
            message=pipe.abstention_message or pipe.override_reason or pipe.clinical_explanation,
            triggered_rules=[r.rule_code for r in pipe.triggered_rules],
            status="ACTIVE",
            requires_clinical_action=True,
        )
        db.add(alert)

    record_audit(
        db,
        action="TRIAGE_ASSESSMENT_COMPLETED",
        resource_type="triage_assessment",
        resource_id=assessment.id,
        actor=actor,
        details={
            "patient_uid": patient.patient_uid,
            "ml_predicted_level": pipe.ml_predicted_level,
            "final_triage_level": pipe.final_triage_level,
            "is_overridden": pipe.is_overridden,
            "abstained": pipe.abstained,
            "triggered_rules": [r.rule_code for r in pipe.triggered_rules],
            "escalation_status": pipe.escalation_status,
        },
    )
    if pipe.is_overridden:
        record_audit(
            db,
            action="EMERGENCY_RULE_OVERRIDE",
            resource_type="patient",
            resource_id=patient.patient_uid,
            actor=actor,
            details={
                "ml_level": pipe.ml_predicted_level,
                "forced_level": pipe.final_triage_level,
                "rules": [r.rule_code for r in pipe.triggered_rules],
            },
        )

    db.commit()
    db.refresh(assessment)

    return TriageAssessmentOut(
        id=assessment.id,
        patient_id=patient.id,
        patient_uid=patient.patient_uid,
        patient_name=patient.full_name,
        vital_sign_id=assessment.vital_sign_id,
        triage_level=assessment.final_triage_level,
        triage_label=assessment.triage_label,
        recommended_department_id=dept.id if dept else None,
        recommended_department_code=dept.code if dept else None,
        recommended_department_name=dept.name if dept else None,
        red_flag_symptoms=assessment.red_flag_symptoms,
        clinical_explanation=assessment.clinical_explanation,
        missing_information=assessment.missing_information,
        invalid_information=assessment.invalid_information,
        model_confidence=assessment.ml_confidence,
        is_confidence_calibrated=assessment.is_confidence_calibrated,
        ml_predicted_level=assessment.ml_predicted_level,
        ml_raw_probabilities=assessment.ml_raw_probabilities,
        escalation_status=assessment.escalation_status,
        is_overridden=assessment.is_overridden,
        override_reason=assessment.override_reason,
        triggered_rules=pipe.triggered_rules,
        abstained=assessment.abstained,
        abstention_message=assessment.abstention_message,
        abstention_reasons=assessment.abstention_reasons,
        validation_status=assessment.validation_status,
        validation_disclaimer=pipe.validation_disclaimer,
        model_version=assessment.model_version,
        original_complaint=pipe.original_complaint,
        normalized_complaint=pipe.normalized_complaint,
        detected_language=pipe.detected_language,
        assessment_duration_ms=assessment.assessment_duration_ms,
        assessed_at=assessment.assessed_at,
    )
