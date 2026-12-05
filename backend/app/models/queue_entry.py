from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class QueueEntry(Base):
    __tablename__ = "queue_entries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    patient_id: Mapped[int] = mapped_column(Integer, ForeignKey("patients.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    department_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("departments.id"), nullable=True)
    triage_assessment_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("triage_assessments.id"), nullable=True)
    priority_level: Mapped[int] = mapped_column(Integer, default=5, nullable=False, index=True)  # 1=highest, 5=lowest
    status: Mapped[str] = mapped_column(String(32), default="WAITING", nullable=False, index=True)  # WAITING | UNDER_ASSESSMENT | IN_CONSULTATION | COMPLETED
    is_emergency: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    requires_human_review: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    queued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    assessment_started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    consultation_started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    patient = relationship("Patient", back_populates="queue_entry")
    department = relationship("Department")
    triage_assessment = relationship("TriageAssessment")
