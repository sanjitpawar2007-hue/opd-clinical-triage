from datetime import datetime
from typing import Any
from pydantic import BaseModel


class AuditLogOut(BaseModel):
    id: int
    actor_id: int | None
    actor_username: str
    actor_role: str
    action: str
    resource_type: str
    resource_id: str
    details_json: dict[str, Any]
    created_at: datetime

    model_config = {"from_attributes": True}


class SystemSettingOut(BaseModel):
    key: str
    value_json: dict[str, Any]
    description: str
    updated_at: datetime

    model_config = {"from_attributes": True}


class SystemSettingUpdateRequest(BaseModel):
    value_json: dict[str, Any]
    description: str | None = None
