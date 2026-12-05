from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_password, verify_password
from app.models.user import User
from app.schemas.auth import UserCreate
from app.services.audit_service import record_audit


def authenticate_user(db: Session, username: str, password: str) -> tuple[User, str] | None:
    user = db.query(User).filter(User.username == username, User.is_active.is_(True)).first()
    if not user or not verify_password(password, user.password_hash):
        record_audit(
            db,
            action="AUTH_LOGIN_FAILED",
            resource_type="user",
            resource_id=username,
            actor_username=username,
            actor_role="anonymous",
            details={"reason": "invalid_credentials"},
        )
        db.commit()
        return None

    token = create_access_token(subject=user.username, role=user.role, user_id=user.id)
    record_audit(
        db,
        action="AUTH_LOGIN_SUCCESS",
        resource_type="user",
        resource_id=user.id,
        actor=user,
        details={"role": user.role},
    )
    db.commit()
    return user, token


def create_user(db: Session, payload: UserCreate, actor: User | None = None) -> User:
    user = User(
        username=payload.username,
        email=payload.email,
        full_name=payload.full_name,
        role=payload.role,
        password_hash=hash_password(payload.password),
        is_active=True,
    )
    db.add(user)
    db.flush()
    record_audit(
        db,
        action="USER_CREATED",
        resource_type="user",
        resource_id=user.id,
        actor=actor,
        details={"username": user.username, "role": user.role},
    )
    db.commit()
    db.refresh(user)
    return user
