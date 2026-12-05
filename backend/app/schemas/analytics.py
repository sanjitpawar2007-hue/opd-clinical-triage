from datetime import datetime
from pydantic import BaseModel


class DepartmentCount(BaseModel):
    department_code: str
    department_name: str
    count: int


class TriageLevelCount(BaseModel):
    triage_level: int
    label: str
    count: int


class RecentRegistrationItem(BaseModel):
    id: int
    patient_uid: str
    full_name: str
    age: int
    sex: str
    chief_complaint: str
    registration_status: str
    triage_level: int | None
    department_name: str | None
    abstained: bool
    is_overridden: bool
    created_at: datetime


class DashboardSummaryOut(BaseModel):
    total_patients_today: int
    total_patients_all_time: int
    patients_waiting: int
    emergency_patients: int
    patients_under_assessment: int
    completed_assessments: int
    abstained_count: int
    average_triage_time_seconds: float | None
    department_distribution: list[DepartmentCount]
    triage_level_distribution: list[TriageLevelCount]
    recent_registrations: list[RecentRegistrationItem]
    active_emergency_alerts_count: int
    validation_banner: str


class PerLevelMetrics(BaseModel):
    level: int
    label: str
    support: int
    precision: float
    recall: float
    f1: float


class ModelEvaluationOut(BaseModel):
    dataset_name: str
    dataset_source: str
    is_clinically_validated: bool
    validation_disclaimer: str
    total_test_samples: int
    train_samples: int
    validation_samples: int
    evaluated_samples: int
    abstained_samples: int
    abstention_rate: float
    emergency_recall: float
    emergency_coverage_with_abstention: float
    under_triage_rate: float
    over_triage_rate: float
    department_accuracy: float
    average_assessment_time_ms: float
    weighted_asymmetric_error_score: float
    asymmetric_penalty_ratio: str
    confusion_matrix: list[list[int]]
    labels: list[int]
    per_level_metrics: list[PerLevelMetrics]
    evaluated_at: datetime


class WaitingTimeMetrics(BaseModel):
    policy_name: str
    total_cases: int
    avg_wait_minutes: float
    median_wait_minutes: float
    max_wait_minutes: float
    emergency_avg_wait_minutes: float
    emergency_median_wait_minutes: float
    emergency_max_wait_minutes: float
    p95_wait_minutes: float


class WaitingTimeComparisonOut(BaseModel):
    arrival_log_name: str
    is_simulated: bool
    simulation_disclaimer: str
    num_consultation_rooms: int
    fcfs_baseline: WaitingTimeMetrics
    priority_scheduling: WaitingTimeMetrics
    overall_avg_reduction_minutes: float
    overall_avg_reduction_pct: float
    emergency_avg_reduction_minutes: float
    emergency_avg_reduction_pct: float
    measured_live_stats: dict[str, float | int | str | None]
