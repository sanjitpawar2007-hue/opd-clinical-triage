from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field


class EmergencyAlertOut(BaseModel):
    id: int
    patient_id: int
    patient_uid: str
    patient_name: str
    triage_assessment_id: int | None
    severity: str
    title: str
    message: str
    triggered_rules: list[str]
    status: str
    requires_clinical_action: bool
    clinical_action_taken: str | None
    resolution_notes: str | None
    acknowledged_by_name: str | None = None
    acknowledged_at: datetime | None
    resolved_by_name: str | None = None
    resolved_at: datetime | None
    created_at: datetime


class AlertAcknowledgeRequest(BaseModel):
    note: str = Field(default="Acknowledged by clinical team", max_length=500)


class AlertResolveRequest(BaseModel):
    clinical_action_taken: Literal[
        "Dispatched to Resuscitation Bay",
        "Bedside Nurse Assessment Completed",
        "Escalated to On-Call Physician",
        "Transferred to Emergency Department",
        "Immediate Vital Re-check & Stabilization",
    ]
    resolution_notes: str = Field(..., min_length=5, max_length=1000)
