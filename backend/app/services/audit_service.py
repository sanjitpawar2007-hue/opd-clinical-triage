from typing import Any
from sqlalchemy.orm import Session

from app.models.audit_log import AuditLog
from app.models.user import User


def record_audit(
    db: Session,
    *,
    action: str,
    resource_type: str,
    resource_id: str | int,
    actor: User | None = None,
    actor_username: str | None = None,
    actor_role: str | None = None,
    details: dict[str, Any] | None = None,
) -> AuditLog:
    """Persist an immutable audit log entry inside the current DB transaction."""
    log = AuditLog(
        actor_id=actor.id if actor else None,
        actor_username=actor.username if actor else (actor_username or "system"),
        actor_role=actor.role if actor else (actor_role or "system"),
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id),
        details_json=details or {},
    )
    db.add(log)
    db.flush()
    return log
