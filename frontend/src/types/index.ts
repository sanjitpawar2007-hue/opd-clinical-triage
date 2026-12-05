export type UserRole = 'admin' | 'nurse';

export interface User {
  id: number;
  username: string;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface Department {
  id: number;
  code: string;
  name: string;
  description: string;
  floor_location: string;
  is_emergency_capable: boolean;
  active_doctors: number;
}

export interface VitalSignInput {
  systolic_bp: number | null;
  diastolic_bp: number | null;
  pulse_rate: number | null;
  temperature: number | null;
  temperature_unit: 'C' | 'F';
  spo2: number | null;
}

export interface VitalSignOut {
  id: number;
  patient_id: number;
  systolic_bp: number | null;
  diastolic_bp: number | null;
  pulse_rate: number | null;
  temperature_c: number | null;
  spo2: number | null;
  missing_vitals: string[];
  invalid_vitals: string[];
  recorded_at: string;
}

export interface VitalValidationSummary {
  missing_vitals: string[];
  invalid_vitals: string[];
  warnings: string[];
  has_missing_essential_vitals: boolean;
  has_invalid_vitals: boolean;
}

export interface PatientCreatePayload {
  full_name: string;
  is_anonymized: boolean;
  age: number;
  sex: 'Male' | 'Female' | 'Other' | 'Unknown';
  chief_complaint: string;
  declared_language: string;
  known_conditions: string[];
  medications: string[];
  vitals: VitalSignInput;
}

export interface PatientUpdatePayload {
  full_name?: string;
  is_anonymized?: boolean;
  age?: number;
  sex?: 'Male' | 'Female' | 'Other' | 'Unknown';
  chief_complaint?: string;
  declared_language?: string;
  known_conditions?: string[];
  medications?: string[];
  vitals?: VitalSignInput;
}

export interface PatientItem {
  id: number;
  patient_uid: string;
  full_name: string;
  is_anonymized: boolean;
  age: number;
  sex: string;
  chief_complaint: string;
  original_complaint: string;
  normalized_complaint: string;
  detected_language: string;
  declared_language: string;
  known_conditions: string[];
  medications: string[];
  registration_status: string;
  is_demo_synthetic: boolean;
  created_at: string;
  updated_at: string;
  latest_vitals: VitalSignOut | null;
  vital_validation: VitalValidationSummary | null;
  latest_triage_level: number | null;
  latest_triage_label: string | null;
  latest_department: string | null;
  latest_abstained: boolean;
  latest_overridden: boolean;
  can_edit_before_assessment: boolean;
}

export interface TriggeredRuleDetail {
  rule_code: string;
  name: string;
  category: string;
  action: string;
  target_level: number | null;
  target_department_code: string | null;
  source_tag: string;
  reason: string;
}

export interface TriageAssessment {
  id: number;
  patient_id: number;
  patient_uid: string;
  patient_name: string;
  vital_sign_id: number | null;
  triage_level: number | null;
  triage_label: string;
  recommended_department_id: number | null;
  recommended_department_code: string | null;
  recommended_department_name: string | null;
  red_flag_symptoms: string[];
  clinical_explanation: string;
  missing_information: string[];
  invalid_information: string[];
  model_confidence: number | null;
  is_confidence_calibrated: boolean;
  ml_predicted_level: number | null;
  ml_raw_probabilities: Record<string, number> | null;
  escalation_status: string;
  is_overridden: boolean;
  override_reason: string | null;
  triggered_rules: TriggeredRuleDetail[];
  abstained: boolean;
  abstention_message: string | null;
  abstention_reasons: string[];
  validation_status: string;
  validation_disclaimer: string;
  model_version: string;
  original_complaint: string;
  normalized_complaint: string;
  detected_language: string;
  assessment_duration_ms: number;
  assessed_at: string;
}

export interface QueueEntry {
  id: number;
  patient_id: number;
  patient_uid: string;
  patient_name: string;
  age: number;
  sex: string;
  chief_complaint: string;
  department_id: number | null;
  department_code: string | null;
  department_name: string | null;
  triage_assessment_id: number | null;
  priority_level: number;
  triage_label: string;
  status: 'WAITING' | 'UNDER_ASSESSMENT' | 'IN_CONSULTATION' | 'COMPLETED';
  is_emergency: boolean;
  requires_human_review: boolean;
  abstained: boolean;
  is_overridden: boolean;
  queued_at: string;
  waiting_seconds: number;
  assessment_started_at: string | null;
  consultation_started_at: string | null;
  completed_at: string | null;
}

export interface EmergencyAlert {
  id: number;
  patient_id: number;
  patient_uid: string;
  patient_name: string;
  triage_assessment_id: number | null;
  severity: 'CRITICAL' | 'HIGH';
  title: string;
  message: string;
  triggered_rules: string[];
  status: 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED';
  requires_clinical_action: boolean;
  clinical_action_taken: string | null;
  resolution_notes: string | null;
  acknowledged_by_name: string | null;
  acknowledged_at: string | null;
  resolved_by_name: string | null;
  resolved_at: string | null;
  created_at: string;
}

export interface ClinicalRule {
  id: number;
  rule_code: string;
  name: string;
  category: 'VITAL_THRESHOLD' | 'RED_FLAG_SYMPTOM' | 'MISSING_VITAL' | 'ABSTENTION';
  condition_json: Record<string, unknown>;
  target_level: number | null;
  target_department_code: string | null;
  action: 'OVERRIDE_EMERGENCY' | 'ESCALATE' | 'ABSTAIN' | 'FLAG';
  priority_order: number;
  source_tag: 'DEV_ONLY_UNVALIDATED' | 'OFFICIAL_CLINICAL_PRIMER';
  is_active: boolean;
  description: string;
  created_at: string;
  updated_at: string;
}

export interface DashboardSummary {
  total_patients_today: number;
  total_patients_all_time: number;
  patients_waiting: number;
  emergency_patients: number;
  patients_under_assessment: number;
  completed_assessments: number;
  abstained_count: number;
  average_triage_time_seconds: number | null;
  department_distribution: { department_code: string; department_name: string; count: number }[];
  triage_level_distribution: { triage_level: number; label: string; count: number }[];
  recent_registrations: {
    id: number;
    patient_uid: string;
    full_name: string;
    age: number;
    sex: string;
    chief_complaint: string;
    registration_status: string;
    triage_level: number | null;
    department_name: string | null;
    abstained: boolean;
    is_overridden: boolean;
    created_at: string;
  }[];
  active_emergency_alerts_count: number;
  validation_banner: string;
}

export interface PerLevelMetrics {
  level: number;
  label: string;
  support: number;
  precision: number;
  recall: number;
  f1: number;
}

export interface ModelEvaluation {
  dataset_name: string;
  dataset_source: string;
  is_clinically_validated: boolean;
  validation_disclaimer: string;
  total_test_samples: number;
  train_samples: number;
  validation_samples: number;
  evaluated_samples: number;
  abstained_samples: number;
  abstention_rate: number;
  emergency_recall: number;
  emergency_coverage_with_abstention: number;
  under_triage_rate: number;
  over_triage_rate: number;
  department_accuracy: number;
  average_assessment_time_ms: number;
  weighted_asymmetric_error_score: number;
  asymmetric_penalty_ratio: string;
  confusion_matrix: number[][];
  labels: number[];
  per_level_metrics: PerLevelMetrics[];
  evaluated_at: string;
}

export interface WaitingTimeMetrics {
  policy_name: string;
  total_cases: number;
  avg_wait_minutes: number;
  median_wait_minutes: number;
  max_wait_minutes: number;
  emergency_avg_wait_minutes: number;
  emergency_median_wait_minutes: number;
  emergency_max_wait_minutes: number;
  p95_wait_minutes: number;
}

export interface WaitingTimeComparison {
  arrival_log_name: string;
  is_simulated: boolean;
  simulation_disclaimer: string;
  num_consultation_rooms: number;
  fcfs_baseline: WaitingTimeMetrics;
  priority_scheduling: WaitingTimeMetrics;
  overall_avg_reduction_minutes: number;
  overall_avg_reduction_pct: number;
  emergency_avg_reduction_minutes: number;
  emergency_avg_reduction_pct: number;
  measured_live_stats: {
    source: string;
    completed_or_seen_count: number;
    currently_waiting_count: number;
    measured_avg_wait_minutes: number | null;
    measured_emergency_avg_wait_minutes: number | null;
  };
}

export interface AuditLog {
  id: number;
  actor_id: number | null;
  actor_username: string;
  actor_role: string;
  action: string;
  resource_type: string;
  resource_id: string;
  details_json: Record<string, unknown>;
  created_at: string;
}
