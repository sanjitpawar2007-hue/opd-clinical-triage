from datetime import datetime
from typing import Literal
from pydantic import BaseModel


class QueueEntryOut(BaseModel):
    id: int
    patient_id: int
    patient_uid: str
    patient_name: str
    age: int
    sex: str
    chief_complaint: str
    department_id: int | None
    department_code: str | None
    department_name: str | None
    triage_assessment_id: int | None
    priority_level: int
    triage_label: str
    status: str
    is_emergency: bool
    requires_human_review: bool
    abstained: bool
    is_overridden: bool
    queued_at: datetime
    waiting_seconds: int
    assessment_started_at: datetime | None
    consultation_started_at: datetime | None
    completed_at: datetime | None


class QueueStatusUpdateRequest(BaseModel):
    status: Literal["WAITING", "UNDER_ASSESSMENT", "IN_CONSULTATION", "COMPLETED"]
    note: str | None = None
