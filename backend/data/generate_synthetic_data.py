"""Synthetic Development Dataset & OPD Arrival Log Generator.

EXPLICIT TRANSPARENCY NOTICE:
No official hospital dataset or OPD arrival log was supplied in the workspace.
This generator creates strictly synthetic development-only data with clear
train/validation/test separation so the ML pipeline, asymmetric evaluator, and
waiting-time simulator operate reproducibly without fabricating clinical validation.
"""

from pathlib import Path
import random
import numpy as np
import pandas as pd


TEMPLATES: list[tuple[int, str, list[str], dict[str, tuple[float, float]]]] = [
    # Level 1 - Resuscitation / Immediate Life Threat
    (
        1,
        "EMERG",
        [
            "Severe crushing chest pain radiating to left arm and jaw with diaphoresis",
            "Patient unresponsive after sudden collapse, shallow gasping breaths",
            "Severe shortness of breath with cyanosis and inability to speak full sentences",
            "Active heavy arterial bleeding from deep laceration, dizzy and pale",
            "Sudden facial droop, slurred speech, and right limb weakness starting 20 minutes ago",
            "Seene mein tez dard aur bayein hath mein dard, pasina aa raha hai",
            "Acute throat swelling and stridor after bee sting, difficulty breathing",
        ],
        {"age": (38, 82), "sbp": (72, 108), "dbp": (45, 70), "hr": (112, 152), "temp": (36.2, 38.0), "spo2": (82, 91)},
    ),
    (
        1,
        "CARD",
        [
            "Sudden central chest tightness radiating to jaw and back, sweating heavily",
            "Syncope episode with persistent chest pain and palpitations",
            "Severe chest pain at rest with rapid irregular heartbeat",
        ],
        {"age": (45, 84), "sbp": (78, 112), "dbp": (48, 72), "hr": (118, 155), "temp": (36.4, 37.5), "spo2": (85, 93)},
    ),
    (
        1,
        "NEURO",
        [
            "Acute onset slurred speech and left hemiparesis",
            "Witnessed generalized tonic-clonic seizure lasting 6 minutes, postictal",
            "Sudden worst headache of life with collapse and vomiting",
        ],
        {"age": (32, 80), "sbp": (140, 210), "dbp": (85, 118), "hr": (88, 128), "temp": (36.5, 37.8), "spo2": (89, 96)},
    ),
    # Level 2 - Emergent
    (
        2,
        "PULM",
        [
            "Acute asthma exacerbation with wheezing and persistent shortness of breath",
            "High fever with productive cough and worsening dyspnea over 2 days",
            "Saans phool rahi hai aur tez bukhar hai",
            "Dificultad para respirar con sibilancias desde esta manana",
        ],
        {"age": (18, 76), "sbp": (105, 148), "dbp": (66, 92), "hr": (102, 134), "temp": (37.5, 39.8), "spo2": (90, 94)},
    ),
    (
        2,
        "CARD",
        [
            "Persistent palpitations with lightheadedness and elevated blood pressure",
            "Exertional chest discomfort relieved partially by rest, known CAD",
            "Severe hypertension with headache and blurred vision",
        ],
        {"age": (42, 78), "sbp": (168, 212), "dbp": (96, 122), "hr": (98, 138), "temp": (36.5, 37.3), "spo2": (93, 98)},
    ),
    (
        2,
        "GASTRO",
        [
            "Severe acute right lower quadrant abdominal pain with persistent vomiting",
            "Hematemesis twice this morning with epigastric tenderness",
            "Sudden severe abdominal pain and fever unable to keep fluids down",
        ],
        {"age": (18, 72), "sbp": (92, 124), "dbp": (58, 78), "hr": (98, 128), "temp": (37.6, 39.4), "spo2": (94, 99)},
    ),
    (
        2,
        "GYN",
        [
            "Severe lower abdominal pain and heavy vaginal bleeding in early pregnancy",
            "Acute pelvic pain with dizziness and tachycardia",
        ],
        {"age": (20, 44), "sbp": (88, 114), "dbp": (55, 75), "hr": (102, 132), "temp": (36.6, 38.2), "spo2": (95, 99)},
    ),
    # Level 3 - Urgent
    (
        3,
        "GENMED",
        [
            "Moderate fever 38.9 C for 3 days with body aches and fatigue",
            "Persistent vomiting and dehydration, tolerating small sips",
            "Painful urination with flank discomfort and low-grade fever",
            "Tez bukhar aur ulti do din se",
        ],
        {"age": (16, 75), "sbp": (106, 138), "dbp": (66, 86), "hr": (86, 112), "temp": (37.8, 39.2), "spo2": (95, 99)},
    ),
    (
        3,
        "ORTHO",
        [
            "Suspected wrist fracture after fall on outstretched hand, moderate pain",
            "Acute ankle sprain unable to bear weight, localized swelling",
            "Deep forearm cut requiring sutures, bleeding controlled with dressing",
        ],
        {"age": (12, 70), "sbp": (110, 142), "dbp": (68, 88), "hr": (78, 106), "temp": (36.5, 37.4), "spo2": (96, 100)},
    ),
    (
        3,
        "PEDS",
        [
            "Child with high fever 39.0 C, ear pulling, and irritability",
            "Pediatric persistent cough and poor oral intake since yesterday",
            "Child with acute gastroenteritis, 4 episodes of vomiting",
        ],
        {"age": (1, 14), "sbp": (90, 114), "dbp": (55, 72), "hr": (102, 130), "temp": (38.0, 39.3), "spo2": (95, 99)},
    ),
    (
        3,
        "NEURO",
        [
            "Severe migraine headache with photophobia and nausea since morning",
            "New onset vertigo and episodic dizziness without focal weakness",
        ],
        {"age": (20, 62), "sbp": (112, 144), "dbp": (70, 88), "hr": (74, 98), "temp": (36.5, 37.2), "spo2": (96, 100)},
    ),
    # Level 4 - Less Urgent
    (
        4,
        "GENMED",
        [
            "Mild sore throat, nasal congestion, and dry cough for 3 days",
            "Localized skin rash on forearm with mild itching, no breathing issues",
            "Mild tension headache relieved partially by acetaminophen",
            "Mild epigastric acidity after meals for 1 week",
        ],
        {"age": (15, 68), "sbp": (110, 134), "dbp": (68, 84), "hr": (68, 92), "temp": (36.5, 37.8), "spo2": (97, 100)},
    ),
    (
        4,
        "ORTHO",
        [
            "Chronic lower back stiffness worsening after lifting box",
            "Mild knee soreness after jogging, able to walk comfortably",
            "Lower back and waist pain after bending or prolonged sitting",
            "Mild shoulder and joint ache without swelling or trauma",
        ],
        {"age": (18, 65), "sbp": (112, 136), "dbp": (70, 86), "hr": (66, 88), "temp": (36.5, 37.1), "spo2": (97, 100)},
    ),
    (
        4,
        "GASTRO",
        [
            "Mild intermittent abdominal bloating and constipation for 4 days",
            "Heartburn symptoms without vomiting or weight loss",
        ],
        {"age": (18, 64), "sbp": (110, 134), "dbp": (68, 84), "hr": (68, 88), "temp": (36.5, 37.2), "spo2": (97, 100)},
    ),
    # Level 5 - Non-Urgent
    (
        5,
        "GENMED",
        [
            "Routine blood pressure medication refill request, feeling well",
            "Annual physical checkup and routine lab review",
            "Minor paper cut dressing change and tetanus status check",
            "Follow-up certificate review for resolved viral cold",
        ],
        {"age": (18, 72), "sbp": (110, 130), "dbp": (70, 82), "hr": (62, 84), "temp": (36.4, 37.0), "spo2": (98, 100)},
    ),
    (
        5,
        "GYN",
        [
            "Routine prenatal checkup with no pain or bleeding",
            "Contraception counseling follow-up visit",
        ],
        {"age": (20, 40), "sbp": (106, 126), "dbp": (66, 80), "hr": (68, 86), "temp": (36.5, 37.0), "spo2": (98, 100)},
    ),
]


def _rand_in(rng: random.Random, bounds: tuple[float, float], is_int: bool = True) -> float | int:
    val = rng.uniform(bounds[0], bounds[1])
    return int(round(val)) if is_int else round(val, 1)


def generate_datasets(data_dir: Path, seed: int = 42) -> dict[str, Path]:
    """Generate stratified synthetic train/val/test datasets + synthetic OPD arrival log."""
    data_dir.mkdir(parents=True, exist_ok=True)
    rng = random.Random(seed)
    np_rng = np.random.default_rng(seed)

    # Target ~1500 balanced-realistic OPD encounters
    level_counts = {1: 180, 2: 270, 3: 420, 4: 390, 5: 240}
    templates_by_level = {
        lvl: [t for t in TEMPLATES if t[0] == lvl] for lvl in range(1, 6)
    }

    rows: list[dict] = []
    idx = 1
    for lvl, target_n in level_counts.items():
        pool = templates_by_level[lvl]
        for _ in range(target_n):
            _, dept, complaints, ranges = rng.choice(pool)
            complaint = rng.choice(complaints)
            age = _rand_in(rng, ranges["age"], is_int=True)
            if dept == "PEDS":
                age = rng.randint(1, 13)
            sex = "Female" if dept == "GYN" else rng.choice(["Male", "Female"])
            sbp = _rand_in(rng, ranges["sbp"], is_int=True)
            dbp = min(sbp - 15, _rand_in(rng, ranges["dbp"], is_int=True))
            hr = _rand_in(rng, ranges["hr"], is_int=True)
            temp_c = _rand_in(rng, ranges["temp"], is_int=False)
            spo2 = _rand_in(rng, ranges["spo2"], is_int=False)

            num_conditions = int(np_rng.choice([0, 1, 2], p=[0.5, 0.35, 0.15]))
            rows.append(
                {
                    "sample_id": f"SYN-{idx:05d}",
                    "age": age,
                    "sex": sex,
                    "systolic_bp": sbp,
                    "diastolic_bp": dbp,
                    "pulse_rate": hr,
                    "temperature_c": temp_c,
                    "spo2": spo2,
                    "chief_complaint": complaint,
                    "num_conditions": num_conditions,
                    "missing_vital_count": 0,
                    "true_triage_level": lvl,
                    "true_department_code": dept,
                    "is_synthetic_dev_only": True,
                }
            )
            idx += 1

    df = pd.DataFrame(rows).sample(frac=1.0, random_state=seed).reset_index(drop=True)

    # Strict stratified 60% train / 20% val / 20% test split (no leakage)
    train_parts, val_parts, test_parts = [], [], []
    for _, grp in df.groupby("true_triage_level"):
        n = len(grp)
        n_train = int(n * 0.6)
        n_val = int(n * 0.2)
        train_parts.append(grp.iloc[:n_train])
        val_parts.append(grp.iloc[n_train : n_train + n_val])
        test_parts.append(grp.iloc[n_train + n_val :])

    train_df = pd.concat(train_parts).sample(frac=1.0, random_state=seed).reset_index(drop=True)
    val_df = pd.concat(val_parts).sample(frac=1.0, random_state=seed).reset_index(drop=True)
    test_df = pd.concat(test_parts).sample(frac=1.0, random_state=seed).reset_index(drop=True)

    full_path = data_dir / "synthetic_triage_dataset.csv"
    train_path = data_dir / "synthetic_train.csv"
    val_path = data_dir / "synthetic_val.csv"
    test_path = data_dir / "synthetic_test.csv"
    df.to_csv(full_path, index=False)
    train_df.to_csv(train_path, index=False)
    val_df.to_csv(val_path, index=False)
    test_df.to_csv(test_path, index=False)

    # Generate synthetic OPD arrival log (320 encounters across an 8-hour shift = 480 min)
    # Explicitly labeled synthetic development arrival log for simulation comparison.
    arrival_rows = []
    current_minute = 0.0
    for i in range(1, 321):
        # Slightly heavier morning burst
        inter_arrival = rng.expovariate(0.72 if current_minute < 240 else 0.55)
        current_minute += inter_arrival
        lvl = rng.choices([1, 2, 3, 4, 5], weights=[0.08, 0.16, 0.34, 0.28, 0.14])[0]
        dept_pool = templates_by_level[lvl]
        _, dept, _, _ = rng.choice(dept_pool)
        # Consultation service duration by acuity (minutes)
        dur_map = {1: (18, 30), 2: (14, 24), 3: (10, 18), 4: (7, 13), 5: (5, 10)}
        service_min = round(rng.uniform(*dur_map[lvl]), 1)
        arrival_rows.append(
            {
                "arrival_seq": i,
                "patient_uid": f"LOG-SYN-{i:04d}",
                "arrival_minute": round(current_minute, 2),
                "true_triage_level": lvl,
                "department_code": dept,
                "consultation_duration_min": service_min,
                "is_synthetic_dev_log": True,
            }
        )

    arrival_path = data_dir / "synthetic_arrival_log.csv"
    pd.DataFrame(arrival_rows).to_csv(arrival_path, index=False)

    return {
        "full": full_path,
        "train": train_path,
        "val": val_path,
        "test": test_path,
        "arrival_log": arrival_path,
    }


if __name__ == "__main__":
    out = generate_datasets(Path(__file__).resolve().parent)
    print("Generated synthetic datasets:", {k: str(v) for k, v in out.items()})
