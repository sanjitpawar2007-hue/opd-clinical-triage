import axios from 'axios';
import { portableApi } from './portableDemoAdapter';
import type {
  AuditLog,
  ClinicalRule,
  DashboardSummary,
  Department,
  EmergencyAlert,
  ModelEvaluation,
  PatientCreatePayload,
  PatientItem,
  PatientUpdatePayload,
  QueueEntry,
  TokenResponse,
  TriageAssessment,
  User,
  VitalSignInput,
  VitalValidationSummary,
  WaitingTimeComparison,
} from '../types';

const TOKEN_KEY = 'hc01_access_token';
const USER_KEY = 'hc01_user';
const IS_PORTABLE = import.meta.env.VITE_PORTABLE_MODE === 'true';

export const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && !err.config?.url?.includes('/auth/login')) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      window.dispatchEvent(new Event('hc01:unauthorized'));
    }
    return Promise.reject(err);
  }
);

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): User | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export function storeAuth(token: string, user: User): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAuth(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export const authApi = {
  login: async (username: string, password: string): Promise<TokenResponse> => {
    if (IS_PORTABLE) return portableApi.auth.login(username, password);
    const { data } = await api.post<TokenResponse>('/auth/login', { username, password });
    return data;
  },
  me: async (): Promise<User> => {
    if (IS_PORTABLE) return portableApi.auth.me();
    const { data } = await api.get<User>('/auth/me');
    return data;
  },
  listUsers: async (): Promise<User[]> => {
    if (IS_PORTABLE) return portableApi.auth.listUsers();
    const { data } = await api.get<User[]>('/auth/users');
    return data;
  },
  createUser: async (payload: {
    username: string;
    email: string;
    full_name: string;
    role: 'admin' | 'nurse';
    password: string;
  }): Promise<User> => {
    if (IS_PORTABLE) return portableApi.auth.createUser(payload);
    const { data } = await api.post<User>('/auth/users', payload);
    return data;
  },
};

export const dashboardApi = {
  summary: async (): Promise<DashboardSummary> => {
    if (IS_PORTABLE) return portableApi.dashboard.summary();
    const { data } = await api.get<DashboardSummary>('/dashboard/summary');
    return data;
  },
  departments: async (): Promise<Department[]> => {
    if (IS_PORTABLE) return portableApi.dashboard.departments();
    const { data } = await api.get<Department[]>('/departments');
    return data;
  },
  health: async (): Promise<{
    status: string;
    demo_mode: boolean;
    database: { connected: boolean; dialect: string; server_version: string; managed_pgserver: boolean };
  }> => {
    if (IS_PORTABLE) return portableApi.dashboard.health();
    const { data } = await api.get('/health');
    return data;
  },
};

export const patientsApi = {
  list: async (params?: { search?: string; status?: string }): Promise<PatientItem[]> => {
    if (IS_PORTABLE) return portableApi.patients.list(params);
    const { data } = await api.get<PatientItem[]>('/patients', { params });
    return data;
  },
  get: async (id: number): Promise<PatientItem> => {
    if (IS_PORTABLE) return portableApi.patients.get(id);
    const { data } = await api.get<PatientItem>(`/patients/${id}`);
    return data;
  },
  create: async (payload: PatientCreatePayload): Promise<PatientItem> => {
    if (IS_PORTABLE) return portableApi.patients.create(payload);
    const { data } = await api.post<PatientItem>('/patients', payload);
    return data;
  },
  update: async (id: number, payload: PatientUpdatePayload): Promise<PatientItem> => {
    if (IS_PORTABLE) return portableApi.patients.update(id, payload);
    const { data } = await api.patch<PatientItem>(`/patients/${id}`, payload);
    return data;
  },
  validateVitals: async (payload: VitalSignInput): Promise<VitalValidationSummary> => {
    if (IS_PORTABLE) return portableApi.patients.validateVitals(payload);
    const { data } = await api.post<VitalValidationSummary>('/patients/validate-vitals', payload);
    return data;
  },
};

export const triageApi = {
  assess: async (payload: {
    patient_id: number;
    updated_vitals?: VitalSignInput | null;
    override_name?: string | null;
    override_complaint?: string | null;
  }): Promise<TriageAssessment> => {
    if (IS_PORTABLE) return portableApi.triage.assess(payload);
    const { data } = await api.post<TriageAssessment>('/triage/assess', payload);
    return data;
  },
  listAssessments: async (limit = 50): Promise<TriageAssessment[]> => {
    if (IS_PORTABLE) return portableApi.triage.listAssessments(limit);
    const { data } = await api.get<TriageAssessment[]>('/triage/assessments', { params: { limit } });
    return data;
  },
  byPatient: async (patientId: number): Promise<TriageAssessment[]> => {
    if (IS_PORTABLE) return portableApi.triage.byPatient(patientId);
    const { data } = await api.get<TriageAssessment[]>(`/triage/patient/${patientId}`);
    return data;
  },
};

export const queueApi = {
  list: async (params?: {
    include_completed?: boolean;
    department_code?: string;
    priority_level?: number;
    status?: string;
    emergency_only?: boolean;
    search?: string;
  }): Promise<QueueEntry[]> => {
    if (IS_PORTABLE) return portableApi.queue.list(params);
    const { data } = await api.get<QueueEntry[]>('/queue', { params });
    return data;
  },
  updateStatus: async (
    entryId: number,
    status: 'WAITING' | 'UNDER_ASSESSMENT' | 'IN_CONSULTATION' | 'COMPLETED',
    note?: string
  ): Promise<QueueEntry> => {
    if (IS_PORTABLE) return portableApi.queue.updateStatus(entryId, status);
    const { data } = await api.patch<QueueEntry>(`/queue/${entryId}/status`, { status, note });
    return data;
  },
};

export const alertsApi = {
  list: async (status?: string): Promise<EmergencyAlert[]> => {
    if (IS_PORTABLE) return portableApi.alerts.list(status);
    const { data } = await api.get<EmergencyAlert[]>('/alerts', { params: status ? { status } : undefined });
    return data;
  },
  acknowledge: async (alertId: number, note = 'Acknowledged by clinical team'): Promise<EmergencyAlert> => {
    if (IS_PORTABLE) return portableApi.alerts.acknowledge(alertId);
    const { data } = await api.post<EmergencyAlert>(`/alerts/${alertId}/acknowledge`, { note });
    return data;
  },
  resolve: async (
    alertId: number,
    payload: {
      clinical_action_taken:
        | 'Dispatched to Resuscitation Bay'
        | 'Bedside Nurse Assessment Completed'
        | 'Escalated to On-Call Physician'
        | 'Transferred to Emergency Department'
        | 'Immediate Vital Re-check & Stabilization';
      resolution_notes: string;
    }
  ): Promise<EmergencyAlert> => {
    if (IS_PORTABLE) return portableApi.alerts.resolve(alertId, payload);
    const { data } = await api.post<EmergencyAlert>(`/alerts/${alertId}/resolve`, payload);
    return data;
  },
};

export const rulesApi = {
  list: async (): Promise<ClinicalRule[]> => {
    if (IS_PORTABLE) return portableApi.rules.list();
    const { data } = await api.get<ClinicalRule[]>('/rules');
    return data;
  },
  create: async (payload: Omit<ClinicalRule, 'id' | 'created_at' | 'updated_at'>): Promise<ClinicalRule> => {
    if (IS_PORTABLE) return portableApi.rules.create(payload);
    const { data } = await api.post<ClinicalRule>('/rules', payload);
    return data;
  },
  update: async (id: number, payload: Partial<ClinicalRule>): Promise<ClinicalRule> => {
    if (IS_PORTABLE) return portableApi.rules.update(id, payload);
    const { data } = await api.patch<ClinicalRule>(`/rules/${id}`, payload);
    return data;
  },
  importRules: async (rules: Omit<ClinicalRule, 'id' | 'created_at' | 'updated_at'>[], replaceDev = true) => {
    if (IS_PORTABLE) return portableApi.rules.importRules(rules);
    const { data } = await api.post<ClinicalRule[]>('/rules/import', rules, {
      params: { replace_existing_dev_rules: replaceDev },
    });
    return data;
  },
};

export const analyticsApi = {
  evaluation: async (): Promise<ModelEvaluation> => {
    if (IS_PORTABLE) return portableApi.analytics.evaluation();
    const { data } = await api.get<ModelEvaluation>('/analytics/evaluation');
    return data;
  },
  uploadEvaluationCsv: async (file: File, isClinicallyValidated = false): Promise<ModelEvaluation> => {
    if (IS_PORTABLE) {
      throw { response: { data: { detail: 'Live CSV evaluation requires running the FastAPI backend.' } } };
    }
    const form = new FormData();
    form.append('file', file);
    const { data } = await api.post<ModelEvaluation>('/analytics/evaluation/upload', form, {
      params: { is_clinically_validated: isClinicallyValidated },
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  waitingTime: async (numRooms = 4): Promise<WaitingTimeComparison> => {
    if (IS_PORTABLE) return portableApi.analytics.waitingTime(numRooms);
    const { data } = await api.get<WaitingTimeComparison>('/analytics/waiting-time', {
      params: { num_rooms: numRooms },
    });
    return data;
  },
  uploadArrivalLogCsv: async (file: File, numRooms = 4): Promise<WaitingTimeComparison> => {
    if (IS_PORTABLE) {
      throw { response: { data: { detail: 'Arrival log simulation upload requires running the FastAPI backend.' } } };
    }
    const form = new FormData();
    form.append('file', file);
    const { data } = await api.post<WaitingTimeComparison>('/analytics/waiting-time/upload', form, {
      params: { num_rooms: numRooms },
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  retrain: async (): Promise<Record<string, unknown>> => {
    if (IS_PORTABLE) return { status: 'disabled_in_portable_mode' };
    const { data } = await api.post<Record<string, unknown>>('/analytics/retrain');
    return data;
  },
};

export const auditApi = {
  list: async (params?: {
    action?: string;
    resource_type?: string;
    actor_username?: string;
    limit?: number;
  }): Promise<AuditLog[]> => {
    if (IS_PORTABLE) return portableApi.audit.list();
    const { data } = await api.get<AuditLog[]>('/audit-logs', { params });
    return data;
  },
};

export const settingsApi = {
  getAll: async (): Promise<{
    settings: { key: string; value_json: Record<string, unknown>; description: string; updated_at: string }[];
    system_status: {
      environment: string;
      demo_mode: boolean;
      using_default_jwt_secret: boolean;
      database: { connected: boolean; dialect: string; server_version: string; managed_pgserver: boolean };
      ml_model: Record<string, unknown>;
    };
  }> => {
    if (IS_PORTABLE) return portableApi.settings.getAll();
    const { data } = await api.get('/settings');
    return data;
  },
  update: async (key: string, value_json: Record<string, unknown>, description?: string) => {
    if (IS_PORTABLE) return portableApi.settings.update(key, value_json);
    const { data } = await api.put(`/settings/${key}`, { value_json, description });
    return data;
  },
};
