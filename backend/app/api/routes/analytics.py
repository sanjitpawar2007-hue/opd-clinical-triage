from pathlib import Path
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
import pandas as pd
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.config import get_settings
from app.core.database import get_db
from app.models.user import User
from app.schemas.analytics import ModelEvaluationOut, WaitingTimeComparisonOut
from app.services.audit_service import record_audit
from app.services.evaluation_service import evaluate_dataset
from app.services.ml_model import load_models, reload_model_cache
from app.services.queue_simulator import compare_waiting_times

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


@router.get("/evaluation", response_model=ModelEvaluationOut)
def get_evaluation_metrics(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "nurse")),
) -> ModelEvaluationOut:
    return evaluate_dataset(db)


@router.post("/evaluation/upload", response_model=ModelEvaluationOut)
async def upload_and_evaluate_csv(
    file: UploadFile = File(...),
    is_clinically_validated: bool = Query(default=False),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles("admin")),
) -> ModelEvaluationOut:
    settings = get_settings()
    uploads_dir = settings.data_dir / "uploads"
    uploads_dir.mkdir(parents=True, exist_ok=True)
    target_path = uploads_dir / "uploaded_eval_dataset.csv"

    content = await file.read()
    target_path.write_bytes(content)

    try:
        df = pd.read_csv(target_path)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Invalid CSV file: {exc}") from exc

    required_cols = {"age", "sex", "chief_complaint", "true_triage_level", "true_department_code"}
    missing = required_cols - set(df.columns)
    if missing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"CSV missing required evaluation columns: {', '.join(sorted(missing))}",
        )

    result = evaluate_dataset(
        db,
        dataset_path=target_path,
        dataset_name=file.filename or "uploaded_eval_dataset.csv",
        is_clinically_validated=is_clinically_validated,
    )
    record_audit(
        db,
        action="EVALUATION_DATASET_RUN",
        resource_type="analytics",
        resource_id=file.filename or "uploaded_eval_dataset.csv",
        actor=admin_user,
        details={"samples": result.total_test_samples, "emergency_recall": result.emergency_recall},
    )
    db.commit()
    return result


@router.get("/waiting-time", response_model=WaitingTimeComparisonOut)
def get_waiting_time_comparison(
    num_rooms: int = Query(default=4, ge=1, le=20),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "nurse")),
) -> WaitingTimeComparisonOut:
    return compare_waiting_times(db, num_consultation_rooms=num_rooms)


@router.post("/waiting-time/upload", response_model=WaitingTimeComparisonOut)
async def upload_and_simulate_arrival_log(
    file: UploadFile = File(...),
    num_rooms: int = Query(default=4, ge=1, le=20),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles("admin")),
) -> WaitingTimeComparisonOut:
    settings = get_settings()
    uploads_dir = settings.data_dir / "uploads"
    uploads_dir.mkdir(parents=True, exist_ok=True)
    target_path = uploads_dir / "uploaded_arrival_log.csv"

    content = await file.read()
    target_path.write_bytes(content)

    try:
        df = pd.read_csv(target_path)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Invalid CSV file: {exc}") from exc

    required = {"arrival_minute", "true_triage_level", "consultation_duration_min"}
    missing = required - set(df.columns)
    if missing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Arrival log CSV missing required columns: {', '.join(sorted(missing))}",
        )

    result = compare_waiting_times(
        db,
        arrival_log_path=target_path,
        arrival_log_name=file.filename or "uploaded_arrival_log.csv",
        num_consultation_rooms=num_rooms,
        is_supplied_official_log=True,
    )
    record_audit(
        db,
        action="ARRIVAL_LOG_SIMULATION_RUN",
        resource_type="analytics",
        resource_id=file.filename or "uploaded_arrival_log.csv",
        actor=admin_user,
        details={"num_rooms": num_rooms, "cases": result.fcfs_baseline.total_cases},
    )
    db.commit()
    return result


@router.get("/model-info")
def get_model_info(_: User = Depends(require_roles("admin", "nurse"))) -> dict:
    _, _, meta = load_models()
    return meta


@router.post("/retrain")
def retrain_ml_model(
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles("admin")),
) -> dict:
    meta = reload_model_cache()
    record_audit(
        db,
        action="ML_MODEL_RETRAINED",
        resource_type="ml_model",
        resource_id=meta.get("model_version", "dev-synthetic"),
        actor=admin_user,
        details=meta,
    )
    db.commit()
    return meta
