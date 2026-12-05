"""Clinical Safety & Asymmetric Cost Evaluation Service.

Implements:
- Confusion matrix across Levels 1–5
- Per-level Precision, Recall, F1
- Emergency recall (true Level 1–2 recall) + abstention-aware emergency coverage
- Under-triage rate and over-triage rate
- Department prediction accuracy
- Abstention rate
- Average assessment duration (ms)
- Weighted Asymmetric Error Score (~20x penalty for under-triaging a true emergency
  compared with 1x penalty for over-triaging a mild case).

LEAKAGE GUARD:
Hidden ground-truth labels (`true_triage_level`, `true_department_code`) are NEVER
passed into `execute_triage_pipeline()`. They are used strictly post-prediction.
"""

from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.schemas.analytics import ModelEvaluationOut, PerLevelMetrics
from app.services.patient_service import TRIAGE_LABELS
from app.services.triage_engine import execute_triage_pipeline
from data.generate_synthetic_data import generate_datasets

LABELS = [1, 2, 3, 4, 5]


def asymmetric_pair_penalty(true_level: int, pred_level: int) -> float:
    """Compute asymmetric error penalty with ~20x emergency under-triage weight."""
    if pred_level == true_level:
        return 0.0
    if pred_level > true_level:
        # Under-triage (predicted less urgent than true acuity)
        diff = pred_level - true_level
        if true_level in (1, 2):
            return float(20 * diff)
        return float(4 * diff)
    # Over-triage (predicted more urgent than true acuity) -> 1x baseline penalty
    return float(true_level - pred_level)


def evaluate_dataset(
    db: Session,
    *,
    dataset_path: Path | None = None,
    dataset_name: str = "synthetic_test.csv (Hold-Out Split)",
    is_clinically_validated: bool = False,
) -> ModelEvaluationOut:
    settings = get_settings()
    data_dir = settings.data_dir

    test_path = dataset_path or (data_dir / "synthetic_test.csv")
    train_path = data_dir / "synthetic_train.csv"
    val_path = data_dir / "synthetic_val.csv"

    if not test_path.exists():
        generate_datasets(data_dir)

    test_df = pd.read_csv(test_path)
    train_count = len(pd.read_csv(train_path)) if train_path.exists() else 0
    val_count = len(pd.read_csv(val_path)) if val_path.exists() else 0

    y_true_all: list[int] = []
    y_pred_eval: list[int] = []
    y_true_eval: list[int] = []
    dept_true_eval: list[str] = []
    dept_pred_eval: list[str] = []
    durations_ms: list[int] = []

    abstained_count = 0
    emergency_total = 0
    emergency_recalled_direct = 0
    emergency_caught_or_abstained = 0

    for _, row in test_df.iterrows():
        # Extract ONLY observable input features — NEVER pass true_triage_level or true_department_code!
        true_lvl = int(row["true_triage_level"])
        true_dept = str(row["true_department_code"])

        def _opt_num(col: str, as_int: bool = False) -> int | float | None:
            val = row.get(col)
            if pd.isna(val):
                return None
            return int(round(float(val))) if as_int else float(val)

        result = execute_triage_pipeline(
            db=db,
            age=int(row["age"]),
            sex=str(row["sex"]),
            complaint_text=str(row["chief_complaint"]),
            declared_language="auto",
            known_conditions=[],
            systolic_bp=_opt_num("systolic_bp", as_int=True),
            diastolic_bp=_opt_num("diastolic_bp", as_int=True),
            pulse_rate=_opt_num("pulse_rate", as_int=True),
            temperature_c=_opt_num("temperature_c", as_int=False),
            spo2=_opt_num("spo2", as_int=False),
        )
        durations_ms.append(result.assessment_duration_ms)
        y_true_all.append(true_lvl)

        if true_lvl in (1, 2):
            emergency_total += 1

        if result.abstained and result.final_triage_level is None:
            abstained_count += 1
            if true_lvl in (1, 2):
                emergency_caught_or_abstained += 1
            continue

        pred_lvl = int(result.final_triage_level)
        y_true_eval.append(true_lvl)
        y_pred_eval.append(pred_lvl)
        dept_true_eval.append(true_dept)
        dept_pred_eval.append(result.recommended_department_code)

        if true_lvl in (1, 2) and pred_lvl in (1, 2):
            emergency_recalled_direct += 1
            emergency_caught_or_abstained += 1

    total_samples = len(test_df)
    eval_n = len(y_pred_eval)

    # 5x5 Confusion matrix (rows=true 1..5, cols=pred 1..5)
    cm = [[0 for _ in LABELS] for _ in LABELS]
    for yt, yp in zip(y_true_eval, y_pred_eval):
        if 1 <= yt <= 5 and 1 <= yp <= 5:
            cm[yt - 1][yp - 1] += 1

    per_level: list[PerLevelMetrics] = []
    for idx, lvl in enumerate(LABELS):
        tp = cm[idx][idx]
        fn = sum(cm[idx]) - tp
        fp = sum(cm[r][idx] for r in range(5)) - tp
        support = sum(cm[idx])
        prec = round(tp / (tp + fp), 4) if (tp + fp) > 0 else 0.0
        rec = round(tp / (tp + fn), 4) if (tp + fn) > 0 else 0.0
        f1 = round((2 * prec * rec) / (prec + rec), 4) if (prec + rec) > 0 else 0.0
        per_level.append(
            PerLevelMetrics(
                level=lvl,
                label=TRIAGE_LABELS[lvl],
                support=support,
                precision=prec,
                recall=rec,
                f1=f1,
            )
        )

    under_count = sum(1 for yt, yp in zip(y_true_eval, y_pred_eval) if yp > yt)
    over_count = sum(1 for yt, yp in zip(y_true_eval, y_pred_eval) if yp < yt)
    dept_correct = sum(1 for dt, dp in zip(dept_true_eval, dept_pred_eval) if dt == dp)
    asym_penalties = [asymmetric_pair_penalty(yt, yp) for yt, yp in zip(y_true_eval, y_pred_eval)]

    # Emergency recall: direct Level 1-2 recall among non-abstained true emergencies
    eval_emerg_total = sum(1 for yt in y_true_eval if yt in (1, 2))
    emerg_recall = round(emergency_recalled_direct / eval_emerg_total, 4) if eval_emerg_total > 0 else 0.0
    emerg_coverage = round(emergency_caught_or_abstained / emergency_total, 4) if emergency_total > 0 else 0.0

    disclaimer = (
        "Evaluated on clinically validated dataset."
        if is_clinically_validated
        else "SIMULATED / SYNTHETIC BENCHMARK: Computed on synthetic hold-out test split (hidden labels withheld from model). Not clinically validated."
    )

    return ModelEvaluationOut(
        dataset_name=dataset_name,
        dataset_source="OFFICIAL_DATASET" if is_clinically_validated else "SYNTHETIC_DEV_SPLIT",
        is_clinically_validated=is_clinically_validated,
        validation_disclaimer=disclaimer,
        total_test_samples=total_samples,
        train_samples=train_count,
        validation_samples=val_count,
        evaluated_samples=eval_n,
        abstained_samples=abstained_count,
        abstention_rate=round(abstained_count / total_samples, 4) if total_samples > 0 else 0.0,
        emergency_recall=emerg_recall,
        emergency_coverage_with_abstention=emerg_coverage,
        under_triage_rate=round(under_count / eval_n, 4) if eval_n > 0 else 0.0,
        over_triage_rate=round(over_count / eval_n, 4) if eval_n > 0 else 0.0,
        department_accuracy=round(dept_correct / eval_n, 4) if eval_n > 0 else 0.0,
        average_assessment_time_ms=round(float(np.mean(durations_ms)), 2) if durations_ms else 0.0,
        weighted_asymmetric_error_score=round(float(np.mean(asym_penalties)), 4) if asym_penalties else 0.0,
        asymmetric_penalty_ratio="20x per level for under-triaging true emergency (Levels 1–2) vs 1x for over-triaging mild cases",
        confusion_matrix=cm,
        labels=LABELS,
        per_level_metrics=per_level,
        evaluated_at=datetime.now(timezone.utc),
    )
