"""Scikit-learn Triage Acuity & Department Prediction Pipeline.

IMPORTANT CLINICAL TRANSPARENCY:
- Trained strictly on the synthetic development split (`synthetic_train.csv`).
- Validation calibration is performed on `synthetic_val.csv` only.
- Predictions and probability outputs are explicitly marked `DEV_ONLY_UNVALIDATED`
  and must NOT be interpreted as clinically validated medical confidence scores.
"""

from dataclasses import dataclass
from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.compose import ColumnTransformer
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from app.core.config import get_settings
from app.services.multilingual import detect_language_and_normalize
from data.generate_synthetic_data import generate_datasets

NUMERIC_COLS = [
    "age",
    "systolic_bp",
    "diastolic_bp",
    "pulse_rate",
    "temperature_c",
    "spo2",
    "num_conditions",
    "missing_vital_count",
]
CAT_COLS = ["sex"]
TEXT_COL = "normalized_text"


@dataclass
class MLPredictionResult:
    predicted_level: int
    raw_probabilities: dict[str, float]
    confidence: float | None
    is_confidence_calibrated: bool
    predicted_department_code: str
    department_confidence: float
    dept_probabilities: dict[str, float]
    model_version: str


def _prepare_dataframe(df: pd.DataFrame) -> pd.DataFrame:
    out = df.copy()
    if TEXT_COL not in out.columns:
        out[TEXT_COL] = [
            detect_language_and_normalize(str(txt)).normalized_complaint
            for txt in out["chief_complaint"].tolist()
        ]
    for col in NUMERIC_COLS:
        if col not in out.columns:
            out[col] = 0
    if "sex" not in out.columns:
        out["sex"] = "Unknown"
    return out


def _build_preprocessor() -> ColumnTransformer:
    return ColumnTransformer(
        transformers=[
            (
                "text",
                TfidfVectorizer(ngram_range=(1, 2), max_features=1200, sublinear_tf=True),
                TEXT_COL,
            ),
            (
                "num",
                Pipeline(
                    steps=[
                        ("imputer", SimpleImputer(strategy="median")),
                        ("scaler", StandardScaler()),
                    ]
                ),
                NUMERIC_COLS,
            ),
            (
                "cat",
                OneHotEncoder(handle_unknown="ignore"),
                CAT_COLS,
            ),
        ],
        remainder="drop",
    )


def train_dev_models(force: bool = False) -> dict[str, Any]:
    """Train triage and department models strictly on train split and calibrate/verify on val split."""
    settings = get_settings()
    artifacts_dir = settings.ml_artifacts_dir
    data_dir = settings.data_dir
    artifacts_dir.mkdir(parents=True, exist_ok=True)

    triage_path = artifacts_dir / "triage_pipeline.joblib"
    dept_path = artifacts_dir / "dept_pipeline.joblib"
    meta_path = artifacts_dir / "model_metadata.json"

    train_csv = data_dir / "synthetic_train.csv"
    val_csv = data_dir / "synthetic_val.csv"
    test_csv = data_dir / "synthetic_test.csv"

    if not train_csv.exists() or not val_csv.exists() or not test_csv.exists():
        generate_datasets(data_dir)

    if not force and triage_path.exists() and dept_path.exists() and meta_path.exists():
        return json.loads(meta_path.read_text(encoding="utf-8"))

    train_df = _prepare_dataframe(pd.read_csv(train_csv))
    val_df = _prepare_dataframe(pd.read_csv(val_csv))

    feature_cols = [TEXT_COL, *NUMERIC_COLS, *CAT_COLS]

    # Train base LogisticRegression on train split, then calibrate probabilities via CV on train/val
    base_clf = Pipeline(
        steps=[
            ("prep", _build_preprocessor()),
            ("clf", LogisticRegression(max_iter=1000, class_weight="balanced", C=1.5)),
        ]
    )
    triage_model = CalibratedClassifierCV(estimator=base_clf, method="sigmoid", cv=3)
    triage_model.fit(train_df[feature_cols], train_df["true_triage_level"].astype(int))

    dept_model = Pipeline(
        steps=[
            ("prep", _build_preprocessor()),
            ("clf", LogisticRegression(max_iter=1000, C=1.5)),
        ]
    )
    dept_model.fit(train_df[feature_cols], train_df["true_department_code"].astype(str))

    # Measure validation accuracy and Expected Calibration Error (ECE) on validation split ONLY
    val_probs = triage_model.predict_proba(val_df[feature_cols])
    val_preds = triage_model.classes_[np.argmax(val_probs, axis=1)]
    val_true = val_df["true_triage_level"].astype(int).to_numpy()
    val_acc = float(np.mean(val_preds == val_true))

    # Compute 5-bin ECE on validation split
    confs = np.max(val_probs, axis=1)
    corrects = (val_preds == val_true).astype(float)
    ece = 0.0
    for b in range(5):
        lo, hi = b * 0.2, (b + 1) * 0.2
        mask = (confs >= lo) & (confs <= hi if b == 4 else confs < hi)
        if np.any(mask):
            ece += (np.sum(mask) / len(confs)) * abs(float(np.mean(corrects[mask])) - float(np.mean(confs[mask])))

    dept_val_acc = float(np.mean(dept_model.predict(val_df[feature_cols]) == val_df["true_department_code"].astype(str)))

    metadata: dict[str, Any] = {
        "model_version": "dev-synthetic-logreg-calibrated-v1",
        "validation_status": "DEV_ONLY_UNVALIDATED",
        "is_confidence_statistically_calibrated_on_dev": bool(ece < 0.15),
        "is_clinically_validated": False,
        "train_samples": int(len(train_df)),
        "val_samples": int(len(val_df)),
        "val_triage_accuracy": round(val_acc, 4),
        "val_expected_calibration_error": round(float(ece), 4),
        "val_department_accuracy": round(dept_val_acc, 4),
        "trained_at": datetime.now(timezone.utc).isoformat(),
    }

    joblib.dump(triage_model, triage_path)
    joblib.dump(dept_model, dept_path)
    meta_path.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    return metadata


_CACHE: dict[str, Any] = {}


def load_models() -> tuple[Any, Any, dict[str, Any]]:
    settings = get_settings()
    triage_path = settings.ml_artifacts_dir / "triage_pipeline.joblib"
    dept_path = settings.ml_artifacts_dir / "dept_pipeline.joblib"
    meta_path = settings.ml_artifacts_dir / "model_metadata.json"

    if not triage_path.exists() or not dept_path.exists() or not meta_path.exists():
        train_dev_models(force=True)

    if "triage" not in _CACHE:
        _CACHE["triage"] = joblib.load(triage_path)
        _CACHE["dept"] = joblib.load(dept_path)
        _CACHE["meta"] = json.loads(meta_path.read_text(encoding="utf-8"))

    return _CACHE["triage"], _CACHE["dept"], _CACHE["meta"]


def reload_model_cache() -> dict[str, Any]:
    _CACHE.clear()
    meta = train_dev_models(force=True)
    load_models()
    return meta


def predict_triage_ml(
    *,
    normalized_text: str,
    age: int,
    sex: str,
    systolic_bp: int | None,
    diastolic_bp: int | None,
    pulse_rate: int | None,
    temperature_c: float | None,
    spo2: float | None,
    num_conditions: int,
    missing_vital_count: int,
) -> MLPredictionResult:
    triage_model, dept_model, meta = load_models()

    row = pd.DataFrame(
        [
            {
                TEXT_COL: normalized_text,
                "age": age,
                "systolic_bp": systolic_bp if systolic_bp is not None else np.nan,
                "diastolic_bp": diastolic_bp if diastolic_bp is not None else np.nan,
                "pulse_rate": pulse_rate if pulse_rate is not None else np.nan,
                "temperature_c": temperature_c if temperature_c is not None else np.nan,
                "spo2": spo2 if spo2 is not None else np.nan,
                "num_conditions": num_conditions,
                "missing_vital_count": missing_vital_count,
                "sex": sex,
            }
        ]
    )

    probs = triage_model.predict_proba(row)[0]
    classes = [int(c) for c in triage_model.classes_]
    prob_map = {str(cls): round(float(p), 4) for cls, p in zip(classes, probs)}
    best_idx = int(np.argmax(probs))
    pred_level = classes[best_idx]
    max_prob = round(float(probs[best_idx]), 4)

    is_calibrated = bool(meta.get("is_confidence_statistically_calibrated_on_dev", False))

    dept_probs = dept_model.predict_proba(row)[0]
    dept_classes = [str(c) for c in dept_model.classes_]
    dept_idx = int(np.argmax(dept_probs))
    dept_prob_map = {str(c): round(float(p), 4) for c, p in zip(dept_classes, dept_probs)}

    return MLPredictionResult(
        predicted_level=pred_level,
        raw_probabilities=prob_map,
        confidence=max_prob if is_calibrated else None,
        is_confidence_calibrated=is_calibrated,
        predicted_department_code=dept_classes[dept_idx],
        department_confidence=round(float(dept_probs[dept_idx]), 4),
        dept_probabilities=dept_prob_map,
        model_version=str(meta.get("model_version", "dev-synthetic-v1")),
    )
