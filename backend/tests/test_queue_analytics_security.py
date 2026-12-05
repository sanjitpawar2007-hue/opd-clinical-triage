from pathlib import Path
import shutil
import tempfile

from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from app.core.database import Base
from app.models.patient import Patient
from app.services.evaluation_service import asymmetric_pair_penalty, evaluate_dataset
from app.services.queue_simulator import compare_waiting_times


def test_queue_priority_ordering_and_fifo_tiebreaking(client, nurse_headers):
    # Register 3 patients and triage them into known priorities:
    # A: Level 4 mild
    # B: Level 1 critical (created later, must jump to front!)
    # C: Level 4 mild (created after A, must appear AFTER A in FIFO within same priority!)
    def make_and_triage(name, complaint, spo2, sbp, hr):
        p = client.post(
            "/api/patients",
            json={
                "full_name": name,
                "is_anonymized": True,
                "age": 40,
                "sex": "Male",
                "chief_complaint": complaint,
                "vitals": {
                    "systolic_bp": sbp,
                    "diastolic_bp": 75,
                    "pulse_rate": hr,
                    "temperature": 36.8,
                    "temperature_unit": "C",
                    "spo2": spo2,
                },
            },
            headers=nurse_headers,
        ).json()
        t = client.post("/api/triage/assess", json={"patient_id": p["id"]}, headers=nurse_headers).json()
        return p, t

    p_low1, _ = make_and_triage("Queue-Low-First", "Mild sore throat and nasal congestion for 3 days", 99.0, 120, 74)
    p_low2, _ = make_and_triage("Queue-Low-Second", "Mild sore throat and nasal congestion for 4 days", 99.0, 122, 76)
    p_emerg, _ = make_and_triage("Queue-Emergency", "Severe crushing chest pain radiating to jaw", 86.0, 84, 134)

    q_res = client.get("/api/queue", headers=nurse_headers)
    assert q_res.status_code == 200
    queue = q_res.json()
    uids = [item["patient_uid"] for item in queue]

    assert p_emerg["patient_uid"] in uids
    assert p_low1["patient_uid"] in uids
    assert p_low2["patient_uid"] in uids

    # Emergency comes before low acuity, and FIFO keeps p_low1 before p_low2
    assert uids.index(p_emerg["patient_uid"]) < uids.index(p_low1["patient_uid"])
    assert uids.index(p_low1["patient_uid"]) < uids.index(p_low2["patient_uid"])

    # Status update works cleanly
    emerg_entry = next(item for item in queue if item["patient_uid"] == p_emerg["patient_uid"])
    upd = client.patch(
        f"/api/queue/{emerg_entry['id']}/status",
        json={"status": "IN_CONSULTATION", "note": "Moved to Resus Bay 1"},
        headers=nurse_headers,
    )
    assert upd.status_code == 200
    assert upd.json()["status"] == "IN_CONSULTATION"


def test_weighted_asymmetric_evaluation_and_waiting_time_simulator(db_session):
    # Verify exact ~20x asymmetric cost penalty ratio
    emerg_under = asymmetric_pair_penalty(1, 2)
    mild_over = asymmetric_pair_penalty(5, 4)
    assert emerg_under == 20.0 * mild_over

    ev = evaluate_dataset(db_session)
    assert ev.total_test_samples == 300
    assert ev.is_clinically_validated is False
    assert ev.emergency_recall >= 0.95
    assert len(ev.confusion_matrix) == 5
    assert sum(sum(row) for row in ev.confusion_matrix) == ev.evaluated_samples

    wt = compare_waiting_times(db_session, num_consultation_rooms=4)
    assert wt.is_simulated is True
    assert wt.fcfs_baseline.total_cases == 320
    assert wt.priority_scheduling.emergency_avg_wait_minutes < wt.fcfs_baseline.emergency_avg_wait_minutes
    assert wt.measured_live_stats["source"] == "MEASURED_POSTGRESQL_LIVE_QUEUE"


def test_rbac_security_and_audit_trail(client, nurse_headers, admin_headers):
    # Unauthenticated access rejected
    assert client.get("/api/patients").status_code == 401
    assert client.get("/api/audit-logs").status_code == 401

    # Nurse cannot create or modify clinical rules (Admin-only)
    rule_payload = {
        "rule_code": "RBAC-TEST-RULE",
        "name": "Nurse Blocked Rule",
        "category": "VITAL_THRESHOLD",
        "condition_json": {"metric": "spo2", "op": "lt", "value": 85},
        "target_level": 1,
        "target_department_code": "EMERG",
        "action": "OVERRIDE_EMERGENCY",
        "priority_order": 99,
        "source_tag": "DEV_ONLY_UNVALIDATED",
        "is_active": True,
        "description": "RBAC check",
    }
    nurse_attempt = client.post("/api/rules", json=rule_payload, headers=nurse_headers)
    assert nurse_attempt.status_code == 403

    # Admin succeeds
    admin_attempt = client.post("/api/rules", json=rule_payload, headers=admin_headers)
    assert admin_attempt.status_code == 201

    # Audit log captures creation
    logs = client.get("/api/audit-logs?action=CLINICAL_RULE_CREATED", headers=admin_headers)
    assert logs.status_code == 200
    assert any(l["resource_id"] == "RBAC-TEST-RULE" for l in logs.json())


def test_postgresql_persistence_across_server_restart():
    import pgserver

    persist_dir = Path(tempfile.mkdtemp(prefix="hc01_persist_"))
    try:
        # Session 1: boot pgserver, create schema, insert patient, shut down pgserver
        srv1 = pgserver.get_server(str(persist_dir))
        uri1 = srv1.get_uri().replace("postgresql://", "postgresql+psycopg2://", 1)
        eng1 = create_engine(uri1)
        Base.metadata.create_all(bind=eng1)
        Session1 = sessionmaker(bind=eng1)
        with Session1() as s1:
            p = Patient(
                patient_uid="OPD-PERSIST-001",
                full_name="Persist-Verify-Patient",
                is_anonymized=True,
                age=50,
                sex="Female",
                chief_complaint="Cough",
                original_complaint="Cough",
                normalized_complaint="Cough",
                detected_language="en",
                declared_language="en",
                known_conditions=[],
                medications=[],
                registration_status="REGISTERED",
                is_demo_synthetic=True,
            )
            s1.add(p)
            s1.commit()
        eng1.dispose()
        srv1.cleanup()

        # Session 2: restart pgserver on the SAME data directory and verify persistence
        srv2 = pgserver.get_server(str(persist_dir))
        uri2 = srv2.get_uri().replace("postgresql://", "postgresql+psycopg2://", 1)
        eng2 = create_engine(uri2)
        with eng2.connect() as conn:
            ver = conn.execute(text("SELECT version()")).fetchone()
            assert "PostgreSQL" in ver[0]
        Session2 = sessionmaker(bind=eng2)
        with Session2() as s2:
            found = s2.query(Patient).filter(Patient.patient_uid == "OPD-PERSIST-001").first()
            assert found is not None
            assert found.full_name == "Persist-Verify-Patient"
        eng2.dispose()
        srv2.cleanup()
    finally:
        shutil.rmtree(persist_dir, ignore_errors=True)
