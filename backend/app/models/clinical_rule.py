from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ClinicalRule(Base):
    __tablename__ = "clinical_rules"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    rule_code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[str] = mapped_column(String(48), nullable=False)  # VITAL_THRESHOLD | RED_FLAG_SYMPTOM | MISSING_VITAL | ABSTENTION
    condition_json: Mapped[dict] = mapped_column(JSON, nullable=False)
    target_level: Mapped[int | None] = mapped_column(Integer, nullable=True)
    target_department_code: Mapped[str | None] = mapped_column(String(32), nullable=True)
    action: Mapped[str] = mapped_column(String(48), nullable=False)  # OVERRIDE_EMERGENCY | ESCALATE | ABSTAIN | FLAG
    priority_order: Mapped[int] = mapped_column(Integer, default=100, nullable=False)
    source_tag: Mapped[str] = mapped_column(String(64), default="DEV_ONLY_UNVALIDATED", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_by_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
