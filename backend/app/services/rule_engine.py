"""Separate Deterministic Clinical Safety Rule Engine.

IMPORTANT:
All pre-seeded rules carry source_tag='DEV_ONLY_UNVALIDATED' because no official
hospital clinical domain primer or validated triage scale was supplied in the workspace.
Official rules can be imported via Admin -> Clinical Rules without altering code.
"""

from dataclasses import dataclass, field
import re
from typing import Any
from sqlalchemy.orm import Session

from app.models.clinical_rule import ClinicalRule
from app.schemas.triage import TriggeredRuleDetail


DEFAULT_DEV_RULES: list[dict[str, Any]] = [
    {
        "rule_code": "DEV-VITAL-SPO2-CRIT",
        "name": "Critical Hypoxemia (SpO2 < 90%)",
        "category": "VITAL_THRESHOLD",
        "condition_json": {"metric": "spo2", "op": "lt", "value": 90},
        "target_level": 1,
        "target_department_code": "EMERG",
        "action": "OVERRIDE_EMERGENCY",
        "priority_order": 10,
        "source_tag": "DEV_ONLY_UNVALIDATED",
        "is_active": True,
        "description": "DEVELOPMENT PLACEHOLDER RULE (UNVALIDATED): Escalates SpO2 < 90% to Level 1 emergency.",
    },
    {
        "rule_code": "DEV-VITAL-SBP-HYPO",
        "name": "Severe Hypotension (Systolic BP < 90 mmHg)",
        "category": "VITAL_THRESHOLD",
        "condition_json": {"metric": "systolic_bp", "op": "lt", "value": 90},
        "target_level": 1,
        "target_department_code": "EMERG",
        "action": "OVERRIDE_EMERGENCY",
        "priority_order": 12,
        "source_tag": "DEV_ONLY_UNVALIDATED",
        "is_active": True,
        "description": "DEVELOPMENT PLACEHOLDER RULE (UNVALIDATED): Escalates shock-range hypotension to Level 1.",
    },
    {
        "rule_code": "DEV-VITAL-HR-BRADY",
        "name": "Severe Bradycardia (Pulse <= 40 bpm)",
        "category": "VITAL_THRESHOLD",
        "condition_json": {"metric": "pulse_rate", "op": "lte", "value": 40},
        "target_level": 1,
        "target_department_code": "EMERG",
        "action": "OVERRIDE_EMERGENCY",
        "priority_order": 14,
        "source_tag": "DEV_ONLY_UNVALIDATED",
        "is_active": True,
        "description": "DEVELOPMENT PLACEHOLDER RULE (UNVALIDATED): Escalates severe bradycardia to Level 1.",
    },
    {
        "rule_code": "DEV-VITAL-SBP-HTN",
        "name": "Severe Hypertension (Systolic BP >= 200 mmHg)",
        "category": "VITAL_THRESHOLD",
        "condition_json": {"metric": "systolic_bp", "op": "gte", "value": 200},
        "target_level": 2,
        "target_department_code": "CARD",
        "action": "OVERRIDE_EMERGENCY",
        "priority_order": 20,
        "source_tag": "DEV_ONLY_UNVALIDATED",
        "is_active": True,
        "description": "DEVELOPMENT PLACEHOLDER RULE (UNVALIDATED): Escalates extreme systolic hypertension to Level 2.",
    },
    {
        "rule_code": "DEV-VITAL-HR-TACHY",
        "name": "Extreme Tachycardia (Pulse >= 135 bpm)",
        "category": "VITAL_THRESHOLD",
        "condition_json": {"metric": "pulse_rate", "op": "gte", "value": 135},
        "target_level": 2,
        "target_department_code": "CARD",
        "action": "OVERRIDE_EMERGENCY",
        "priority_order": 22,
        "source_tag": "DEV_ONLY_UNVALIDATED",
        "is_active": True,
        "description": "DEVELOPMENT PLACEHOLDER RULE (UNVALIDATED): Escalates extreme tachycardia to Level 2.",
    },
    {
        "rule_code": "DEV-VITAL-TEMP-HYPER",
        "name": "Hyperpyrexia (Temp >= 40.0 C)",
        "category": "VITAL_THRESHOLD",
        "condition_json": {"metric": "temperature_c", "op": "gte", "value": 40.0},
        "target_level": 2,
        "target_department_code": "GENMED",
        "action": "OVERRIDE_EMERGENCY",
        "priority_order": 25,
        "source_tag": "DEV_ONLY_UNVALIDATED",
        "is_active": True,
        "description": "DEVELOPMENT PLACEHOLDER RULE (UNVALIDATED): Escalates extreme fever >= 40C to Level 2.",
    },
    {
        "rule_code": "DEV-RF-CARDIAC",
        "name": "Acute Cardiac Red-Flag Symptoms",
        "category": "RED_FLAG_SYMPTOM",
        "condition_json": {
            "keywords": [
                "severe chest pain",
                "crushing chest",
                "chest pain radiating",
                "left arm radiating pain",
                "jaw pain",
                "chest tightness",
                "chest pain",
            ]
        },
        "target_level": 1,
        "target_department_code": "CARD",
        "action": "OVERRIDE_EMERGENCY",
        "priority_order": 15,
        "source_tag": "DEV_ONLY_UNVALIDATED",
        "is_active": True,
        "description": "DEVELOPMENT PLACEHOLDER RULE (UNVALIDATED): Acute ischemic chest pain red-flag override.",
    },
    {
        "rule_code": "DEV-RF-AIRWAY",
        "name": "Respiratory Distress / Airway Compromise",
        "category": "RED_FLAG_SYMPTOM",
        "condition_json": {
            "keywords": [
                "shortness of breath",
                "cannot breathe",
                "stridor",
                "cyanosis",
                "gasping",
                "severe dyspnea",
                "respiratory distress",
            ]
        },
        "target_level": 1,
        "target_department_code": "PULM",
        "action": "OVERRIDE_EMERGENCY",
        "priority_order": 16,
        "source_tag": "DEV_ONLY_UNVALIDATED",
        "is_active": True,
        "description": "DEVELOPMENT PLACEHOLDER RULE (UNVALIDATED): Airway or severe dyspnea red-flag override.",
    },
    {
        "rule_code": "DEV-RF-NEURO",
        "name": "Acute Neurological / Stroke Red Flags",
        "category": "RED_FLAG_SYMPTOM",
        "condition_json": {
            "keywords": [
                "slurred speech",
                "stroke suspicion",
                "facial droop",
                "hemiparesis",
                "unconscious",
                "seizure",
                "limb numbness",
                "loss of consciousness",
            ]
        },
        "target_level": 1,
        "target_department_code": "NEURO",
        "action": "OVERRIDE_EMERGENCY",
        "priority_order": 17,
        "source_tag": "DEV_ONLY_UNVALIDATED",
        "is_active": True,
        "description": "DEVELOPMENT PLACEHOLDER RULE (UNVALIDATED): Stroke/seizure/unconscious red-flag override.",
    },
    {
        "rule_code": "DEV-RF-BLEED-ANAPH",
        "name": "Active Hemorrhage / Anaphylaxis / Syncope",
        "category": "RED_FLAG_SYMPTOM",
        "condition_json": {
            "keywords": [
                "active bleeding",
                "severe bleeding",
                "hemorrhage",
                "anaphylaxis",
                "throat swelling",
                "syncope",
                "fainting",
            ]
        },
        "target_level": 1,
        "target_department_code": "EMERG",
        "action": "OVERRIDE_EMERGENCY",
        "priority_order": 18,
        "source_tag": "DEV_ONLY_UNVALIDATED",
        "is_active": True,
        "description": "DEVELOPMENT PLACEHOLDER RULE (UNVALIDATED): Severe bleeding, anaphylaxis, or syncope override.",
    },
    {
        "rule_code": "DEV-MV-ESSENTIAL",
        "name": "Multiple Essential Vitals Missing (>= 2)",
        "category": "MISSING_VITAL",
        "condition_json": {"missing_count_gte": 2},
        "target_level": 2,
        "target_department_code": None,
        "action": "ABSTAIN",
        "priority_order": 30,
        "source_tag": "DEV_ONLY_UNVALIDATED",
        "is_active": True,
        "description": "DEVELOPMENT PLACEHOLDER RULE (UNVALIDATED): Abstain and escalate to nurse if >= 2 vitals missing.",
    },
    {
        "rule_code": "DEV-MV-SPO2-RESP",
        "name": "Missing SpO2 with Respiratory Complaint",
        "category": "MISSING_VITAL",
        "condition_json": {
            "missing_vital": "spo2",
            "complaint_keywords": ["breath", "dyspnea", "cough", "wheezing", "asthma", "chest"],
        },
        "target_level": 2,
        "target_department_code": "PULM",
        "action": "ABSTAIN",
        "priority_order": 32,
        "source_tag": "DEV_ONLY_UNVALIDATED",
        "is_active": True,
        "description": "DEVELOPMENT PLACEHOLDER RULE (UNVALIDATED): Missing SpO2 during respiratory presentation requires nurse assessment.",
    },
    {
        "rule_code": "DEV-ABST-INVALID-VITALS",
        "name": "Invalid / Physiologically Implausible Vitals",
        "category": "ABSTENTION",
        "condition_json": {"invalid_vitals_present": True},
        "target_level": 2,
        "target_department_code": None,
        "action": "ABSTAIN",
        "priority_order": 5,
        "source_tag": "DEV_ONLY_UNVALIDATED",
        "is_active": True,
        "description": "DEVELOPMENT PLACEHOLDER RULE (UNVALIDATED): Abstain immediately when vital signs fail physiological bounds.",
    },
]


@dataclass
class RuleEvaluationResult:
    triggered_rules: list[TriggeredRuleDetail] = field(default_factory=list)
    red_flag_symptoms: list[str] = field(default_factory=list)
    forced_emergency_level: int | None = None
    forced_department_code: str | None = None
    requires_abstention: bool = False
    abstention_reasons: list[str] = field(default_factory=list)
    has_missing_vital_escalation: bool = False
    is_official_ruleset: bool = False


def _compare_metric(actual: float, op: str, target: float) -> bool:
    if op == "lt":
        return actual < target
    if op == "lte":
        return actual <= target
    if op == "gt":
        return actual > target
    if op == "gte":
        return actual >= target
    if op == "eq":
        return actual == target
    return False


def evaluate_clinical_rules(
    *,
    rules: list[ClinicalRule],
    vitals_dict: dict[str, float | int | None],
    missing_vitals: list[str],
    invalid_vitals: list[str],
    combined_complaint_text: str,
) -> RuleEvaluationResult:
    """Evaluate active deterministic safety rules before or alongside ML inference."""
    result = RuleEvaluationResult()
    lowered_text = combined_complaint_text.lower()

    active_rules = sorted((r for r in rules if r.is_active), key=lambda r: r.priority_order)
    result.is_official_ruleset = len(active_rules) > 0 and all(
        r.source_tag == "OFFICIAL_CLINICAL_PRIMER" for r in active_rules
    )

    for rule in active_rules:
        cond = rule.condition_json or {}
        matched = False
        reason = ""

        if rule.category == "VITAL_THRESHOLD":
            metric = str(cond.get("metric", ""))
            op = str(cond.get("op", ""))
            target_val = cond.get("value")
            actual_val = vitals_dict.get(metric)
            # Only apply vital threshold rule when vital is valid (not flagged invalid)
            if (
                actual_val is not None
                and target_val is not None
                and metric not in invalid_vitals
                and not ("bp_inversion" in invalid_vitals and metric in ("systolic_bp", "diastolic_bp"))
            ):
                if _compare_metric(float(actual_val), op, float(target_val)):
                    matched = True
                    reason = f"Vital '{metric}' = {actual_val} triggered rule ({op} {target_val})."

        elif rule.category == "RED_FLAG_SYMPTOM":
            keywords = cond.get("keywords", [])
            hits: list[str] = []
            for kw in keywords:
                kw_str = str(kw).strip().lower()
                if not kw_str:
                    continue
                if re.search(rf"(?<!\w){re.escape(kw_str)}(?!\w)", lowered_text):
                    hits.append(kw_str)
            if hits:
                matched = True
                for h in hits:
                    if h not in result.red_flag_symptoms:
                        result.red_flag_symptoms.append(h)
                reason = f"Red-flag symptom phrase(s) detected: {', '.join(hits)}."

        elif rule.category == "MISSING_VITAL":
            count_gte = cond.get("missing_count_gte")
            req_vital = cond.get("missing_vital")
            kw_list = cond.get("complaint_keywords", [])
            if count_gte is not None and len(missing_vitals) >= int(count_gte):
                matched = True
                result.has_missing_vital_escalation = True
                reason = f"{len(missing_vitals)} essential vital signs are missing ({', '.join(missing_vitals)})."
            elif req_vital and req_vital in missing_vitals:
                if not kw_list or any(str(k).lower() in lowered_text for k in kw_list):
                    matched = True
                    result.has_missing_vital_escalation = True
                    reason = f"Essential vital '{req_vital}' is missing for high-risk presentation."

        elif rule.category == "ABSTENTION":
            if cond.get("invalid_vitals_present") and len(invalid_vitals) > 0:
                matched = True
                reason = f"Physiologically invalid vital measurement(s): {', '.join(invalid_vitals)}."

        if matched:
            detail = TriggeredRuleDetail(
                rule_code=rule.rule_code,
                name=rule.name,
                category=rule.category,
                action=rule.action,
                target_level=rule.target_level,
                target_department_code=rule.target_department_code,
                source_tag=rule.source_tag,
                reason=reason,
            )
            result.triggered_rules.append(detail)

            if rule.action in ("OVERRIDE_EMERGENCY", "ESCALATE") and rule.target_level is not None:
                if result.forced_emergency_level is None or rule.target_level < result.forced_emergency_level:
                    result.forced_emergency_level = rule.target_level
                if rule.target_department_code and result.forced_department_code is None:
                    result.forced_department_code = rule.target_department_code

            if rule.action == "ABSTAIN":
                result.requires_abstention = True
                if reason not in result.abstention_reasons:
                    result.abstention_reasons.append(reason)
                if rule.target_level is not None and (
                    result.forced_emergency_level is None or rule.target_level < result.forced_emergency_level
                ):
                    result.forced_emergency_level = rule.target_level

    return result


def load_active_rules(db: Session) -> list[ClinicalRule]:
    return (
        db.query(ClinicalRule)
        .filter(ClinicalRule.is_active.is_(True))
        .order_by(ClinicalRule.priority_order.asc())
        .all()
    )
