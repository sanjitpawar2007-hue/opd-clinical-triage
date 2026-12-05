from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field


class ClinicalRuleBase(BaseModel):
    rule_code: str = Field(..., min_length=2, max_length=64)
    name: str = Field(..., min_length=3, max_length=160)
    category: Literal["VITAL_THRESHOLD", "RED_FLAG_SYMPTOM", "MISSING_VITAL", "ABSTENTION"]
    condition_json: dict[str, Any]
    target_level: int | None = Field(default=None, ge=1, le=5)
    target_department_code: str | None = Field(default=None, max_length=32)
    action: Literal["OVERRIDE_EMERGENCY", "ESCALATE", "ABSTAIN", "FLAG"]
    priority_order: int = Field(default=100, ge=1, le=1000)
    source_tag: Literal["DEV_ONLY_UNVALIDATED", "OFFICIAL_CLINICAL_PRIMER"] = "DEV_ONLY_UNVALIDATED"
    is_active: bool = True
    description: str = ""


class ClinicalRuleCreate(ClinicalRuleBase):
    pass


class ClinicalRuleUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=3, max_length=160)
    condition_json: dict[str, Any] | None = None
    target_level: int | None = Field(default=None, ge=1, le=5)
    target_department_code: str | None = Field(default=None, max_length=32)
    action: Literal["OVERRIDE_EMERGENCY", "ESCALATE", "ABSTAIN", "FLAG"] | None = None
    priority_order: int | None = Field(default=None, ge=1, le=1000)
    source_tag: Literal["DEV_ONLY_UNVALIDATED", "OFFICIAL_CLINICAL_PRIMER"] | None = None
    is_active: bool | None = None
    description: str | None = None


class ClinicalRuleOut(ClinicalRuleBase):
    id: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
