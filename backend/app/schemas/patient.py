from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field


class VitalSignInput(BaseModel):
    systolic_bp: int | None = Field(default=None, description="Systolic BP in mmHg")
    diastolic_bp: int | None = Field(default=None, description="Diastolic BP in mmHg")
    pulse_rate: int | None = Field(default=None, description="Heart rate / pulse in bpm")
    temperature: float | None = Field(default=None, description="Body temperature in C or F")
    temperature_unit: Literal["C", "F"] = "C"
    spo2: float | None = Field(default=None, description="Oxygen saturation %")


class VitalSignOut(BaseModel):
    id: int
    patient_id: int
    systolic_bp: int | None
    diastolic_bp: int | None
    pulse_rate: int | None
    temperature_c: float | None
    spo2: float | None
    missing_vitals: list[str]
    invalid_vitals: list[str]
    recorded_at: datetime

    model_config = {"from_attributes": True}


class VitalValidationSummary(BaseModel):
    missing_vitals: list[str]
    invalid_vitals: list[str]
    warnings: list[str]
    has_missing_essential_vitals: bool
    has_invalid_vitals: bool


class PatientCreate(BaseModel):
    full_name: str = Field(..., min_length=1, max_length=128)
    is_anonymized: bool = False
    age: int = Field(..., ge=0, le=120)
    sex: Literal["Male", "Female", "Other", "Unknown"]
    chief_complaint: str = Field(..., min_length=2, max_length=2000)
    declared_language: str = Field(default="auto", max_length=32)
    known_conditions: list[str] = Field(default_factory=list)
    medications: list[str] = Field(default_factory=list)
    vitals: VitalSignInput = Field(default_factory=VitalSignInput)


class PatientUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=128)
    is_anonymized: bool | None = None
    age: int | None = Field(default=None, ge=0, le=120)
    sex: Literal["Male", "Female", "Other", "Unknown"] | None = None
    chief_complaint: str | None = Field(default=None, min_length=2, max_length=2000)
    declared_language: str | None = Field(default=None, max_length=32)
    known_conditions: list[str] | None = None
    medications: list[str] | None = None
    vitals: VitalSignInput | None = None


class PatientListItem(BaseModel):
    id: int
    patient_uid: str
    full_name: str
    is_anonymized: bool
    age: int
    sex: str
    chief_complaint: str
    original_complaint: str
    normalized_complaint: str
    detected_language: str
    declared_language: str
    known_conditions: list[str]
    medications: list[str]
    registration_status: str
    is_demo_synthetic: bool
    created_at: datetime
    updated_at: datetime
    latest_vitals: VitalSignOut | None = None
    vital_validation: VitalValidationSummary | None = None
    latest_triage_level: int | None = None
    latest_triage_label: str | None = None
    latest_department: str | None = None
    latest_abstained: bool = False
    latest_overridden: bool = False
    can_edit_before_assessment: bool = True
