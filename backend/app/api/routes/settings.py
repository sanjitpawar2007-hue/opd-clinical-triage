from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.config import get_settings
from app.core.database import check_db_health, get_db
from app.models.system_setting import SystemSetting
from app.models.user import User
from app.schemas.audit import SystemSettingOut, SystemSettingUpdateRequest
from app.services.audit_service import record_audit
from app.services.ml_model import load_models

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.get("")
def get_all_settings(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "nurse")),
) -> dict:
    settings_rows = db.query(SystemSetting).order_by(SystemSetting.key.asc()).all()
    cfg = get_settings()
    _, _, ml_meta = load_models()
    return {
        "settings": [SystemSettingOut.model_validate(s).model_dump() for s in settings_rows],
        "system_status": {
            "environment": cfg.environment,
            "demo_mode": cfg.demo_mode,
            "using_default_jwt_secret": cfg.using_default_jwt_secret,
            "database": check_db_health(),
            "ml_model": ml_meta,
        },
    }


@router.put("/{key}", response_model=SystemSettingOut)
def update_setting(
    key: str,
    payload: SystemSettingUpdateRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles("admin")),
) -> SystemSettingOut:
    setting = db.query(SystemSetting).filter(SystemSetting.key == key).first()
    if not setting:
        setting = SystemSetting(
            key=key,
            value_json=payload.value_json,
            description=payload.description or "",
            updated_by_id=admin_user.id,
        )
        db.add(setting)
    else:
        setting.value_json = payload.value_json
        if payload.description is not None:
            setting.description = payload.description
        setting.updated_by_id = admin_user.id

    record_audit(
        db,
        action="SYSTEM_SETTING_UPDATED",
        resource_type="system_setting",
        resource_id=key,
        actor=admin_user,
        details=payload.value_json,
    )
    db.commit()
    db.refresh(setting)
    return SystemSettingOut.model_validate(setting)
