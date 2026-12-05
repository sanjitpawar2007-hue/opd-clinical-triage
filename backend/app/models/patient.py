from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Patient(Base):
    __tablename__ = "patients"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    patient_uid: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    full_name: Mapped[str] = mapped_column(String(128), nullable=False)
    is_anonymized: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    age: Mapped[int] = mapped_column(Integer, nullable=False)
    sex: Mapped[str] = mapped_column(String(24), nullable=False)
    chief_complaint: Mapped[str] = mapped_column(Text, nullable=False)
    original_complaint: Mapped[str] = mapped_column(Text, nullable=False)
    normalized_complaint: Mapped[str] = mapped_column(Text, default="", nullable=False)
    detected_language: Mapped[str] = mapped_column(String(32), default="en", nullable=False)
    declared_language: Mapped[str] = mapped_column(String(32), default="auto", nullable=False)
    known_conditions: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    medications: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    registration_status: Mapped[str] = mapped_column(String(32), default="REGISTERED", nullable=False, index=True)
    is_demo_synthetic: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    registered_by_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    vitals = relationship("VitalSign", back_populates="patient", order_by="VitalSign.recorded_at.desc()")
    assessments = relationship("TriageAssessment", back_populates="patient", order_by="TriageAssessment.assessed_at.desc()")
    queue_entry = relationship("QueueEntry", back_populates="patient", uselist=False)
    alerts = relationship("EmergencyAlert", back_populates="patient", order_by="EmergencyAlert.created_at.desc()")
