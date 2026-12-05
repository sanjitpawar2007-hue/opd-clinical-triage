from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class TriageAssessment(Base):
    __tablename__ = "triage_assessments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    patient_id: Mapped[int] = mapped_column(Integer, ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True)
    vital_sign_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("vital_signs.id"), nullable=True)
    ml_predicted_level: Mapped[int | None] = mapped_column(Integer, nullable=True)
    ml_raw_probabilities: Mapped[dict[str, float] | None] = mapped_column(JSON, nullable=True)
    ml_confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    is_confidence_calibrated: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    final_triage_level: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    triage_label: Mapped[str] = mapped_column(String(64), nullable=False)
    recommended_department_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("departments.id"), nullable=True)
    red_flag_symptoms: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    clinical_explanation: Mapped[str] = mapped_column(Text, nullable=False)
    missing_information: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    invalid_information: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    escalation_status: Mapped[str] = mapped_column(String(64), default="NONE", nullable=False)
    is_overridden: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    override_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    triggered_rule_codes: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    abstained: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    abstention_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    abstention_reasons: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    validation_status: Mapped[str] = mapped_column(String(64), default="DEV_ONLY_UNVALIDATED", nullable=False)
    model_version: Mapped[str] = mapped_column(String(64), default="dev-synthetic-v1", nullable=False)
    assessment_duration_ms: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    assessed_by_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    assessed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)

    patient = relationship("Patient", back_populates="assessments")
    recommended_department = relationship("Department")
    vital_sign = relationship("VitalSign")
