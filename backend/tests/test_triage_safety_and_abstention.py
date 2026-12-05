from app.services.triage_engine import ABSTENTION_EXACT_MESSAGE


def _create_patient(client, headers, **overrides):
    base = {
        "full_name": "Synthetic-Triage-Case",
        "is_anonymized": True,
        "age": 48,
        "sex": "Male",
        "chief_complaint": "Routine prescription refill checkup",
        "declared_language": "en",
        "known_conditions": [],
        "medications": [],
        "vitals": {
            "systolic_bp": 120,
            "diastolic_bp": 78,
            "pulse_rate": 76,
            "temperature": 36.8,
            "temperature_unit": "C",
            "spo2": 98.0,
        },
    }
    base.update(overrides)
    res = client.post("/api/patients", json=base, headers=headers)
    assert res.status_code == 201, res.text
    return res.json()


def test_emergency_override_prevents_ml_downgrade_and_creates_nondismissible_alert(client, nurse_headers):
    # Mild text + normal BP/SpO2/Temp paired with severe bradycardia (pulse = 38 bpm):
    # ML model predicts Level 5 (Non-Urgent), and deterministic rule DEV-VITAL-HR-BRADY overrides to Level 1!
    patient = _create_patient(
        client,
        nurse_headers,
        chief_complaint="Mild paper cut dressing change and tetanus checkup",
        vitals={
            "systolic_bp": 120,
            "diastolic_bp": 78,
            "pulse_rate": 38,
            "temperature": 36.8,
            "temperature_unit": "C",
            "spo2": 98.0,
        },
    )
    triage_res = client.post("/api/triage/assess", json={"patient_id": patient["id"]}, headers=nurse_headers)
    assert triage_res.status_code == 200, triage_res.text
    out = triage_res.json()

    assert out["ml_predicted_level"] >= 3
    assert out["triage_level"] == 1
    assert out["is_overridden"] is True
    assert out["escalation_status"] == "RULE_OVERRIDE_EMERGENCY"
    assert "DEV-VITAL-HR-BRADY" in [r["rule_code"] for r in out["triggered_rules"]]
    assert out["validation_status"] == "DEV_ONLY_UNVALIDATED"

    # Verify non-dismissible emergency alert created
    alerts_res = client.get("/api/alerts?status=ACTIVE", headers=nurse_headers)
    assert alerts_res.status_code == 200
    matching = [a for a in alerts_res.json() if a["patient_id"] == patient["id"]]
    assert len(matching) >= 1
    alert_id = matching[0]["id"]

    # Attempting to resolve without proper clinical notes fails validation (422)
    bad_resolve = client.post(
        f"/api/alerts/{alert_id}/resolve",
        json={"clinical_action_taken": "Dispatched to Resuscitation Bay", "resolution_notes": "ok"},
        headers=nurse_headers,
    )
    assert bad_resolve.status_code == 422

    # Valid clinical action resolves alert and records attribution
    ok_resolve = client.post(
        f"/api/alerts/{alert_id}/resolve",
        json={
            "clinical_action_taken": "Dispatched to Resuscitation Bay",
            "resolution_notes": "Placed on high-flow O2 and IV access established; physician bedside.",
        },
        headers=nurse_headers,
    )
    assert ok_resolve.status_code == 200
    assert ok_resolve.json()["status"] == "RESOLVED"


def test_abstention_on_missing_vitals_invalid_vitals_and_ambiguous_complaint(client, nurse_headers):
    # 1. Missing essential vitals (>= 2 missing)
    p_missing = _create_patient(
        client,
        nurse_headers,
        chief_complaint="Shortness of breath since morning",
        vitals={"systolic_bp": None, "diastolic_bp": None, "pulse_rate": 98, "temperature": 37.2, "temperature_unit": "C", "spo2": None},
    )
    r1 = client.post("/api/triage/assess", json={"patient_id": p_missing["id"]}, headers=nurse_headers).json()
    assert r1["abstained"] is True
    assert r1["abstention_message"] == ABSTENTION_EXACT_MESSAGE

    # 2. Physiologically invalid vitals (SpO2 = 125%)
    p_invalid = _create_patient(
        client,
        nurse_headers,
        chief_complaint="Mild sore throat for 2 days",
        vitals={"systolic_bp": 120, "diastolic_bp": 80, "pulse_rate": 78, "temperature": 37.0, "temperature_unit": "C", "spo2": 125.0},
    )
    r2 = client.post("/api/triage/assess", json={"patient_id": p_invalid["id"]}, headers=nurse_headers).json()
    assert r2["abstained"] is True
    assert r2["abstention_message"] == ABSTENTION_EXACT_MESSAGE
    assert "spo2" in r2["invalid_information"]

    # 3. Ambiguous / gibberish complaint (with normal vitals -> abstains cleanly)
    p_ambig = _create_patient(
        client,
        nurse_headers,
        chief_complaint="xyzqwertasdf",
    )
    r3 = client.post("/api/triage/assess", json={"patient_id": p_ambig["id"]}, headers=nurse_headers).json()
    assert r3["abstained"] is True
    assert r3["abstention_message"] == ABSTENTION_EXACT_MESSAGE

    # 4. Critical vital (SpO2 = 87%) with brief complaint "as" escalates cleanly to L1 without contradictory abstention,
    #    and re-running with override_complaint updates complaint and clears abstention on normal vitals.
    p_crit_brief = _create_patient(
        client,
        nurse_headers,
        chief_complaint="as",
        vitals={"systolic_bp": 120, "diastolic_bp": 78, "pulse_rate": 90, "temperature": 37.0, "temperature_unit": "C", "spo2": 87.0},
    )
    r4 = client.post("/api/triage/assess", json={"patient_id": p_crit_brief["id"]}, headers=nurse_headers).json()
    assert r4["triage_level"] == 1
    assert r4["abstained"] is False

    r4_updated = client.post(
        "/api/triage/assess",
        json={
            "patient_id": p_crit_brief["id"],
            "override_complaint": "Mild sore throat and cough",
            "updated_vitals": {"systolic_bp": 120, "diastolic_bp": 78, "pulse_rate": 78, "temperature": 37.0, "temperature_unit": "C", "spo2": 98.0},
        },
        headers=nurse_headers,
    ).json()
    assert r4_updated["abstained"] is False
    assert r4_updated["original_complaint"] == "Mild sore throat and cough"
    assert r4_updated["triage_level"] in (4, 5)


def test_multilingual_complaint_preservation_and_red_flag_detection(client, nurse_headers):
    hinglish_text = "Seene mein tez dard aur saans phool rahi hai"
    p = _create_patient(
        client,
        nurse_headers,
        chief_complaint=hinglish_text,
        declared_language="auto",
        vitals={"systolic_bp": 135, "diastolic_bp": 85, "pulse_rate": 114, "temperature": 37.1, "temperature_unit": "C", "spo2": 93.0},
    )
    assert p["original_complaint"] == hinglish_text
    assert p["detected_language"] == "hi-translit"
    assert "chest pain" in p["normalized_complaint"].lower()

    res = client.post("/api/triage/assess", json={"patient_id": p["id"]}, headers=nurse_headers)
    assert res.status_code == 200
    data = res.json()
    assert data["original_complaint"] == hinglish_text
    assert data["triage_level"] == 1
    assert len(data["red_flag_symptoms"]) >= 1


def test_low_confidence_abstention_and_dashboard_summary_db_counts(client, nurse_headers, db_session, monkeypatch):
    from app.services.ml_model import MLPredictionResult
    from app.services import triage_engine

    # Simulate low ML confidence (0.31 < default threshold 0.45) on non-critical presentation
    monkeypatch.setattr(
        triage_engine,
        "predict_triage_ml",
        lambda **_: MLPredictionResult(
            predicted_level=4,
            raw_probabilities={"1": 0.05, "2": 0.15, "3": 0.29, "4": 0.31, "5": 0.20},
            confidence=0.31,
            is_confidence_calibrated=True,
            predicted_department_code="GENMED",
            department_confidence=0.40,
            dept_probabilities={"GENMED": 0.40},
            model_version="dev-synthetic-test",
        ),
    )

    res_low_conf = triage_engine.execute_triage_pipeline(
        db=db_session,
        age=35,
        sex="Female",
        complaint_text="Mild knee soreness after jogging and mild cough",
        declared_language="en",
        known_conditions=[],
        systolic_bp=122,
        diastolic_bp=78,
        pulse_rate=82,
        temperature_c=37.1,
        spo2=98.0,
        confidence_threshold=0.45,
    )
    assert res_low_conf.abstained is True
    assert res_low_conf.abstention_message == ABSTENTION_EXACT_MESSAGE
    assert any("below safety threshold" in r for r in res_low_conf.abstention_reasons)

    # Dashboard summary must reflect live PostgreSQL rows
    dash = client.get("/api/dashboard/summary", headers=nurse_headers)
    assert dash.status_code == 200
    d = dash.json()
    assert d["total_patients_all_time"] >= 7
    assert d["completed_assessments"] >= 6
    assert len(d["department_distribution"]) >= 5
    assert len(d["triage_level_distribution"]) == 5


def test_demographic_department_guard_prevents_gyn_for_male_and_peds_for_adult(db_session):
    from app.services.triage_engine import execute_triage_pipeline

    res_male = execute_triage_pipeline(
        db=db_session,
        age=20,
        sex="Male",
        complaint_text="have a pain in waist",
        declared_language="en",
        known_conditions=["Asthma"],
        systolic_bp=105,
        diastolic_bp=68,
        pulse_rate=79,
        temperature_c=36.1,
        spo2=96.0,
    )
    assert res_male.recommended_department_code != "GYN"
    assert res_male.recommended_department_code == "ORTHO"
    assert res_male.abstained is False

    res_adult = execute_triage_pipeline(
        db=db_session,
        age=42,
        sex="Female",
        complaint_text="Ear pulling and persistent cough since yesterday",
        declared_language="en",
        known_conditions=[],
        systolic_bp=118,
        diastolic_bp=76,
        pulse_rate=86,
        temperature_c=38.1,
        spo2=97.0,
    )
    assert res_adult.recommended_department_code != "PEDS"
