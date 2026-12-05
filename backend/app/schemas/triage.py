from datetime import datetime
from pydantic import BaseModel, Field

from app.schemas.patient import VitalSignInput


class TriggeredRuleDetail(BaseModel):
    rule_code: str
    name: str
    category: str
    action: str
    target_level: int | None
    target_department_code: str | None
    source_tag: str
    reason: str


class TriageAssessmentRequest(BaseModel):
    patient_id: int
    updated_vitals: VitalSignInput | None = None
    override_name: str | None = Field(default=None, max_length=128)
    override_complaint: str | None = Field(default=None, max_length=2000)


class TriageAssessmentOut(BaseModel):
    id: int
    patient_id: int
    patient_uid: str
    patient_name: str
    vital_sign_id: int | None
    triage_level: int | None
    triage_label: str
    recommended_department_id: int | None
    recommended_department_code: str | None
    recommended_department_name: str | None
    red_flag_symptoms: list[str]
    clinical_explanation: str
    missing_information: list[str]
    invalid_information: list[str]
    model_confidence: float | None
    is_confidence_calibrated: bool
    ml_predicted_level: int | None
    ml_raw_probabilities: dict[str, float] | None
    escalation_status: str
    is_overridden: bool
    override_reason: str | None
    triggered_rules: list[TriggeredRuleDetail]
    abstained: bool
    abstention_message: str | None
    abstention_reasons: list[str]
    validation_status: str
    validation_disclaimer: str
    model_version: str
    original_complaint: str
    normalized_complaint: str
    detected_language: str
    assessment_duration_ms: int
    assessed_at: datetime
