from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.database import get_db
from app.models.clinical_rule import ClinicalRule
from app.models.user import User
from app.schemas.rules import ClinicalRuleCreate, ClinicalRuleOut, ClinicalRuleUpdate
from app.services.audit_service import record_audit

router = APIRouter(prefix="/api/rules", tags=["clinical_rules"])


@router.get("", response_model=list[ClinicalRuleOut])
def list_rules(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "nurse")),
) -> list[ClinicalRuleOut]:
    rules = db.query(ClinicalRule).order_by(ClinicalRule.priority_order.asc(), ClinicalRule.id.asc()).all()
    return [ClinicalRuleOut.model_validate(r) for r in rules]


@router.post("", response_model=ClinicalRuleOut, status_code=status.HTTP_201_CREATED)
def create_rule(
    payload: ClinicalRuleCreate,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles("admin")),
) -> ClinicalRuleOut:
    existing = db.query(ClinicalRule).filter(ClinicalRule.rule_code == payload.rule_code).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Rule code already exists.")

    rule = ClinicalRule(**payload.model_dump(), created_by_id=admin_user.id)
    db.add(rule)
    db.flush()
    record_audit(
        db,
        action="CLINICAL_RULE_CREATED",
        resource_type="clinical_rule",
        resource_id=rule.rule_code,
        actor=admin_user,
        details={"source_tag": rule.source_tag, "action": rule.action, "target_level": rule.target_level},
    )
    db.commit()
    db.refresh(rule)
    return ClinicalRuleOut.model_validate(rule)


@router.patch("/{rule_id}", response_model=ClinicalRuleOut)
def update_rule(
    rule_id: int,
    payload: ClinicalRuleUpdate,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles("admin")),
) -> ClinicalRuleOut:
    rule = db.query(ClinicalRule).filter(ClinicalRule.id == rule_id).first()
    if not rule:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Clinical rule not found.")

    update_data = payload.model_dump(exclude_unset=True)
    for k, v in update_data.items():
        setattr(rule, k, v)

    record_audit(
        db,
        action="CLINICAL_RULE_UPDATED",
        resource_type="clinical_rule",
        resource_id=rule.rule_code,
        actor=admin_user,
        details=update_data,
    )
    db.commit()
    db.refresh(rule)
    return ClinicalRuleOut.model_validate(rule)


@router.post("/import", response_model=list[ClinicalRuleOut])
def import_official_rules(
    payload: list[ClinicalRuleCreate],
    replace_existing_dev_rules: bool = True,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles("admin")),
) -> list[ClinicalRuleOut]:
    """Import an official hospital clinical ruleset JSON without changing code."""
    if replace_existing_dev_rules:
        db.query(ClinicalRule).filter(ClinicalRule.source_tag == "DEV_ONLY_UNVALIDATED").update(
            {"is_active": False}
        )

    imported: list[ClinicalRule] = []
    for item in payload:
        existing = db.query(ClinicalRule).filter(ClinicalRule.rule_code == item.rule_code).first()
        if existing:
            for k, v in item.model_dump().items():
                setattr(existing, k, v)
            imported.append(existing)
        else:
            rule = ClinicalRule(**item.model_dump(), created_by_id=admin_user.id)
            db.add(rule)
            imported.append(rule)

    db.flush()
    record_audit(
        db,
        action="CLINICAL_RULES_IMPORTED",
        resource_type="clinical_rule",
        resource_id="batch_import",
        actor=admin_user,
        details={"count": len(payload), "replace_dev_rules": replace_existing_dev_rules},
    )
    db.commit()
    return [ClinicalRuleOut.model_validate(r) for r in imported]
