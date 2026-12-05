"""Idempotent PostgreSQL seed data for HC-01 Development & Demo Mode.

All seeded patient cases are explicitly fictional (`is_demo_synthetic=True`),
containing zero real PHI, and clinical rules are tagged `DEV_ONLY_UNVALIDATED`.
"""

from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.clinical_rule import ClinicalRule
from app.models.department import Department
from app.models.patient import Patient
from app.models.system_setting import SystemSetting
from app.models.user import User
from app.models.vital_sign import VitalSign
from app.schemas.patient import VitalSignInput
from app.services.audit_service import record_audit
from app.services.multilingual import detect_language_and_normalize
from app.services.patient_service import convert_temperature_to_celsius, validate_vitals
from app.services.rule_engine import DEFAULT_DEV_RULES
from app.services.triage_engine import run_and_persist_triage

DEPARTMENTS = [
    ("EMERG", "Emergency & Resuscitation", "Immediate life-saving stabilization bay", "Ground Floor - Bay A", True, 3),
    ("CARD", "Cardiology OPD", "Chest pain, arrhythmias, hypertension evaluation", "Floor 1 - Wing B", True, 2),
    ("PULM", "Pulmonology OPD", "Dyspnea, asthma, respiratory infections", "Floor 1 - Wing C", True, 2),
    ("NEURO", "Neurology OPD", "Stroke screening, seizures, acute headache", "Floor 2 - Wing A", True, 2),
    ("GENMED", "General Medicine OPD", "Fever, primary acute medical care, follow-ups", "Ground Floor - Wing C", False, 4),
    ("ORTHO", "Orthopedics & Trauma", "Fractures, sprains, musculoskeletal injuries", "Ground Floor - Wing D", False, 2),
    ("PEDS", "Pediatrics OPD", "Infants, children, adolescent acute visits", "Floor 1 - Wing A", False, 2),
    ("GYN", "Gynecology & Obstetrics", "Pelvic pain, pregnancy triage, OB/GYN care", "Floor 2 - Wing B", False, 2),
    ("GASTRO", "Gastroenterology OPD", "Acute abdominal pain, GI bleeding, vomiting", "Floor 2 - Wing C", False, 2),
]

DEMO_PATIENTS = [
    {
        "uid": "OPD-DEMO-0001",
        "name": "Anon-Demo-101",
        "age": 61,
        "sex": "Male",
        "complaint": "Severe crushing chest pain radiating to left arm and jaw with sweating",
        "lang": "en",
        "conditions": ["Hypertension", "Type 2 Diabetes"],
        "meds": ["Metformin 500mg", "Amlodipine 5mg"],
        "vitals": {"systolic_bp": 84, "diastolic_bp": 54, "pulse_rate": 128, "temperature": 36.8, "spo2": 88.0},
        "minutes_ago": 18,
        "run_triage": True,
    },
    {
        "uid": "OPD-DEMO-0002",
        "name": "Anon-Demo-102",
        "age": 54,
        "sex": "Female",
        "complaint": "Seene mein tez dard aur saans phool rahi hai",
        "lang": "auto",
        "conditions": ["Asthma"],
        "meds": ["Salbutamol Inhaler"],
        "vitals": {"systolic_bp": 134, "diastolic_bp": 84, "pulse_rate": 116, "temperature": 37.2, "spo2": 91.0},
        "minutes_ago": 14,
        "run_triage": True,
    },
    {
        "uid": "OPD-DEMO-0003",
        "name": "Anon-Demo-103",
        "age": 42,
        "sex": "Male",
        "complaint": "High fever 39.0 C for 3 days with persistent vomiting and body aches",
        "lang": "en",
        "conditions": [],
        "meds": [],
        "vitals": {"systolic_bp": 118, "diastolic_bp": 76, "pulse_rate": 102, "temperature": 39.0, "spo2": 97.0},
        "minutes_ago": 27,
        "run_triage": True,
    },
    {
        "uid": "OPD-DEMO-0004",
        "name": "Anon-Demo-104",
        "age": 29,
        "sex": "Female",
        "complaint": "Mild sore throat and dry cough for 3 days, tolerating fluids well",
        "lang": "en",
        "conditions": [],
        "meds": [],
        "vitals": {"systolic_bp": 116, "diastolic_bp": 74, "pulse_rate": 78, "temperature": 37.3, "spo2": 99.0},
        "minutes_ago": 35,
        "run_triage": True,
    },
    {
        "uid": "OPD-DEMO-0005",
        "name": "Anon-Demo-105",
        "age": 47,
        "sex": "Male",
        "complaint": "Not feeling well",
        "lang": "en",
        "conditions": [],
        "meds": [],
        "vitals": {"systolic_bp": None, "diastolic_bp": None, "pulse_rate": 84, "temperature": 37.0, "spo2": None},
        "minutes_ago": 9,
        "run_triage": True,  # Demonstrates Abstention ("Cannot safely assess — send to nurse now.")
    },
    {
        "uid": "OPD-DEMO-0006",
        "name": "Anon-Demo-106",
        "age": 66,
        "sex": "Female",
        "complaint": "Routine blood pressure medication refill checkup, feeling completely fine",
        "lang": "en",
        "conditions": ["Essential Hypertension"],
        "meds": ["Losartan 50mg"],
        "vitals": {"systolic_bp": 124, "diastolic_bp": 78, "pulse_rate": 72, "temperature": 36.6, "spo2": 99.0},
        "minutes_ago": 42,
        "run_triage": True,
    },
    {
        "uid": "OPD-DEMO-0007",
        "name": "Anon-Demo-107",
        "age": 34,
        "sex": "Male",
        "complaint": "Acute ankle sprain after twisting ankle on stairs, swelling localized",
        "lang": "en",
        "conditions": [],
        "meds": [],
        "vitals": {"systolic_bp": 128, "diastolic_bp": 80, "pulse_rate": 88, "temperature": 36.8, "spo2": 98.0},
        "minutes_ago": 4,
        "run_triage": False,  # Registered & awaiting AI Triage Assessment (editable pre-assessment!)
    },
]


def seed_database(db: Session) -> None:
    """Populate initial users, departments, clinical rules, settings, and demo cases idempotently."""
    # 1. Users
    if db.query(User).count() == 0:
        admin = User(
            username="admin",
            email="admin@opd-triage.local",
            full_name="Dr. Priya Sharma (Triage Admin)",
            role="admin",
            password_hash=hash_password("Admin@OPD2026"),
            is_active=True,
        )
        nurse = User(
            username="nurse",
            email="nurse@opd-triage.local",
            full_name="Nurse Arjun Nair (OPD Triage Desk)",
            role="nurse",
            password_hash=hash_password("Nurse@OPD2026"),
            is_active=True,
        )
        db.add_all([admin, nurse])
        db.flush()
    else:
        admin = db.query(User).filter(User.role == "admin").first() or db.query(User).first()

    # 2. Departments
    existing_codes = {d.code for d in db.query(Department).all()}
    for code, name, desc, floor, emerg, docs in DEPARTMENTS:
        if code not in existing_codes:
            db.add(
                Department(
                    code=code,
                    name=name,
                    description=desc,
                    floor_location=floor,
                    is_emergency_capable=emerg,
                    active_doctors=docs,
                    is_active=True,
                )
            )
    db.flush()

    # 3. Default Dev Clinical Rules (explicitly labeled DEV_ONLY_UNVALIDATED)
    existing_rules = {r.rule_code for r in db.query(ClinicalRule).all()}
    for rule_def in DEFAULT_DEV_RULES:
        if rule_def["rule_code"] not in existing_rules:
            db.add(ClinicalRule(**rule_def, created_by_id=admin.id if admin else None))
    db.flush()

    # 4. System Settings
    if db.query(SystemSetting).filter(SystemSetting.key == "triage_policy").first() is None:
        db.add(
            SystemSetting(
                key="triage_policy",
                value_json={
                    "abstention_confidence_threshold": 0.45,
                    "require_clinical_action_for_alerts": True,
                    "validation_mode": "DEV_ONLY_UNVALIDATED",
                    "demo_mode": True,
                    "simulation_consultation_rooms": 4,
                },
                description="Core safety thresholds, abstention policy, and clinical validation mode.",
                updated_by_id=admin.id if admin else None,
            )
        )
        db.flush()

    # 5. Seed synthetic demo patients only if patients table is empty
    if db.query(Patient).count() == 0:
        now = datetime.now(timezone.utc)
        for item in DEMO_PATIENTS:
            created_at = now - timedelta(minutes=item["minutes_ago"])
            ml_txt = detect_language_and_normalize(item["complaint"], item["lang"])
            p = Patient(
                patient_uid=item["uid"],
                full_name=item["name"],
                is_anonymized=True,
                age=item["age"],
                sex=item["sex"],
                chief_complaint=item["complaint"],
                original_complaint=ml_txt.original_complaint,
                normalized_complaint=ml_txt.normalized_complaint,
                detected_language=ml_txt.detected_language,
                declared_language=item["lang"],
                known_conditions=item["conditions"],
                medications=item["meds"],
                registration_status="REGISTERED",
                is_demo_synthetic=True,
                registered_by_id=admin.id if admin else None,
                created_at=created_at,
                updated_at=created_at,
            )
            db.add(p)
            db.flush()

            v_in = VitalSignInput(**item["vitals"], temperature_unit="C")
            val_sum = validate_vitals(v_in)
            v = VitalSign(
                patient_id=p.id,
                systolic_bp=v_in.systolic_bp,
                diastolic_bp=v_in.diastolic_bp,
                pulse_rate=v_in.pulse_rate,
                temperature_c=convert_temperature_to_celsius(v_in.temperature, "C"),
                spo2=v_in.spo2,
                missing_vitals=val_sum.missing_vitals,
                invalid_vitals=val_sum.invalid_vitals,
                recorded_by_id=admin.id if admin else None,
                recorded_at=created_at,
            )
            db.add(v)
            db.flush()
            db.refresh(p)

            if item["run_triage"]:
                run_and_persist_triage(db, patient=p, actor=admin)

        record_audit(
            db,
            action="SYSTEM_SEED_COMPLETED",
            resource_type="system",
            resource_id="demo_seed",
            actor=admin,
            details={"note": "Seeded synthetic non-PHI demo data with DEV_ONLY_UNVALIDATED clinical rules."},
        )

    db.commit()
