def test_patient_registration_unique_ids_and_pre_assessment_edit(client, nurse_headers):
    payload = {
        "full_name": "Test-Patient-Alpha",
        "is_anonymized": True,
        "age": 38,
        "sex": "Female",
        "chief_complaint": "Mild headache and fever 101.3 F for two days",
        "declared_language": "en",
        "known_conditions": ["Migraine"],
        "medications": ["Paracetamol 500mg"],
        "vitals": {
            "systolic_bp": 118,
            "diastolic_bp": 76,
            "pulse_rate": 84,
            "temperature": 101.3,
            "temperature_unit": "F",
            "spo2": 98.0,
        },
    }
    res1 = client.post("/api/patients", json=payload, headers=nurse_headers)
    assert res1.status_code == 201, res1.text
    p1 = res1.json()
    assert p1["patient_uid"].startswith("OPD-")
    assert p1["latest_vitals"]["temperature_c"] == 38.5
    assert p1["can_edit_before_assessment"] is True

    res2 = client.post("/api/patients", json=payload, headers=nurse_headers)
    assert res2.status_code == 201
    p2 = res2.json()
    assert p1["patient_uid"] != p2["patient_uid"]

    # Edit before assessment succeeds
    edit_res = client.patch(
        f"/api/patients/{p1['id']}",
        json={"age": 39, "chief_complaint": "Mild headache and fever 38.5 C"},
        headers=nurse_headers,
    )
    assert edit_res.status_code == 200
    assert edit_res.json()["age"] == 39

    # Run triage assessment
    triage_res = client.post("/api/triage/assess", json={"patient_id": p1["id"]}, headers=nurse_headers)
    assert triage_res.status_code == 200
    assert triage_res.json()["triage_level"] in (1, 2, 3, 4, 5)

    # Pre-assessment edit blocked after assessment
    blocked_edit = client.patch(
        f"/api/patients/{p1['id']}",
        json={"age": 40},
        headers=nurse_headers,
    )
    assert blocked_edit.status_code == 409


def test_patient_validation_rejects_invalid_demographics_and_flags_vitals(client, nurse_headers):
    # Age out of range rejected with 422
    bad_age = {
        "full_name": "Invalid Age",
        "age": 145,
        "sex": "Male",
        "chief_complaint": "Cough",
        "vitals": {},
    }
    res_bad = client.post("/api/patients", json=bad_age, headers=nurse_headers)
    assert res_bad.status_code == 422

    # Missing and invalid vital warnings check
    check_res = client.post(
        "/api/patients/validate-vitals",
        json={
            "systolic_bp": 80,
            "diastolic_bp": 110,  # SBP <= DBP inversion
            "pulse_rate": 15,     # < 20 implausible
            "temperature": 48.0,  # > 45 C implausible
            "temperature_unit": "C",
            "spo2": None,         # missing
        },
        headers=nurse_headers,
    )
    assert check_res.status_code == 200
    data = check_res.json()
    assert data["has_invalid_vitals"] is True
    assert "spo2" in data["missing_vitals"]
    assert "bp_inversion" in data["invalid_vitals"]
    assert "pulse_rate" in data["invalid_vitals"]
    assert "temperature_c" in data["invalid_vitals"]
