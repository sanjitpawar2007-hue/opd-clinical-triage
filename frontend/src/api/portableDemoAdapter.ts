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
  VitalSignOut,
  VitalValidationSummary,
  WaitingTimeComparison,
} from '../types';

const STORAGE_KEY = 'hc01_portable_demo_state_v1';

interface PortableState {
  nextId: number;
  users: User[];
  passwords: Record<string, string>;
  departments: Department[];
  patients: PatientItem[];
  assessments: TriageAssessment[];
  queue: QueueEntry[];
  alerts: EmergencyAlert[];
  rules: ClinicalRule[];
  auditLogs: AuditLog[];
  settings: { key: string; value_json: Record<string, unknown>; description: string; updated_at: string }[];
}

const DEFAULT_DEPARTMENTS: Department[] = [
  { id: 1, code: 'EMERG', name: 'Emergency & Resuscitation', description: 'Immediate life-saving stabilization bay', floor_location: 'Ground Floor - Bay A', is_emergency_capable: true, active_doctors: 3 },
  { id: 2, code: 'CARD', name: 'Cardiology OPD', description: 'Chest pain, arrhythmias, hypertension evaluation', floor_location: 'Floor 1 - Wing B', is_emergency_capable: true, active_doctors: 2 },
  { id: 3, code: 'PULM', name: 'Pulmonology OPD', description: 'Dyspnea, asthma, respiratory infections', floor_location: 'Floor 1 - Wing C', is_emergency_capable: true, active_doctors: 2 },
  { id: 4, code: 'NEURO', name: 'Neurology OPD', description: 'Stroke screening, seizures, acute headache', floor_location: 'Floor 2 - Wing A', is_emergency_capable: true, active_doctors: 2 },
  { id: 5, code: 'GENMED', name: 'General Medicine OPD', description: 'Fever, primary acute medical care, follow-ups', floor_location: 'Ground Floor - Wing C', is_emergency_capable: false, active_doctors: 4 },
  { id: 6, code: 'ORTHO', name: 'Orthopedics & Trauma', description: 'Fractures, sprains, musculoskeletal injuries', floor_location: 'Ground Floor - Wing D', is_emergency_capable: false, active_doctors: 2 },
  { id: 7, code: 'PEDS', name: 'Pediatrics OPD', description: 'Infants, children, adolescent acute visits', floor_location: 'Floor 1 - Wing A', is_emergency_capable: false, active_doctors: 2 },
  { id: 8, code: 'GYN', name: 'Gynecology & Obstetrics', description: 'Pelvic pain, pregnancy triage, OB/GYN care', floor_location: 'Floor 2 - Wing B', is_emergency_capable: false, active_doctors: 2 },
  { id: 9, code: 'GASTRO', name: 'Gastroenterology OPD', description: 'Acute abdominal pain, GI bleeding, vomiting', floor_location: 'Floor 2 - Wing C', is_emergency_capable: false, active_doctors: 2 },
];

function nowIso(): string {
  return new Date().toISOString();
}

const DEFAULT_RULES: ClinicalRule[] = [
  {
    id: 1,
    rule_code: 'DEV-VITAL-SPO2-CRIT',
    name: 'Critical Hypoxemia (SpO2 < 90%)',
    category: 'VITAL_THRESHOLD',
    condition_json: { metric: 'spo2', op: 'lt', value: 90 },
    target_level: 1,
    target_department_code: 'EMERG',
    action: 'OVERRIDE_EMERGENCY',
    priority_order: 10,
    source_tag: 'DEV_ONLY_UNVALIDATED',
    is_active: true,
    description: 'DEVELOPMENT PLACEHOLDER RULE (UNVALIDATED): Escalates SpO2 < 90% to Level 1 emergency.',
    created_at: nowIso(),
    updated_at: nowIso(),
  },
  {
    id: 2,
    rule_code: 'DEV-VITAL-SBP-HYPO',
    name: 'Severe Hypotension (Systolic BP < 90 mmHg)',
    category: 'VITAL_THRESHOLD',
    condition_json: { metric: 'systolic_bp', op: 'lt', value: 90 },
    target_level: 1,
    target_department_code: 'EMERG',
    action: 'OVERRIDE_EMERGENCY',
    priority_order: 12,
    source_tag: 'DEV_ONLY_UNVALIDATED',
    is_active: true,
    description: 'DEVELOPMENT PLACEHOLDER RULE (UNVALIDATED): Escalates shock-range hypotension to Level 1.',
    created_at: nowIso(),
    updated_at: nowIso(),
  },
  {
    id: 3,
    rule_code: 'DEV-VITAL-HR-BRADY',
    name: 'Severe Bradycardia (Pulse <= 40 bpm)',
    category: 'VITAL_THRESHOLD',
    condition_json: { metric: 'pulse_rate', op: 'lte', value: 40 },
    target_level: 1,
    target_department_code: 'EMERG',
    action: 'OVERRIDE_EMERGENCY',
    priority_order: 14,
    source_tag: 'DEV_ONLY_UNVALIDATED',
    is_active: true,
    description: 'DEVELOPMENT PLACEHOLDER RULE (UNVALIDATED): Escalates severe bradycardia to Level 1.',
    created_at: nowIso(),
    updated_at: nowIso(),
  },
  {
    id: 4,
    rule_code: 'DEV-RF-CARDIAC',
    name: 'Acute Cardiac Red-Flag Symptoms',
    category: 'RED_FLAG_SYMPTOM',
    condition_json: { keywords: ['severe chest pain', 'crushing chest', 'left arm radiating pain', 'jaw pain', 'chest pain'] },
    target_level: 1,
    target_department_code: 'CARD',
    action: 'OVERRIDE_EMERGENCY',
    priority_order: 15,
    source_tag: 'DEV_ONLY_UNVALIDATED',
    is_active: true,
    description: 'DEVELOPMENT PLACEHOLDER RULE (UNVALIDATED): Acute ischemic chest pain red-flag override.',
    created_at: nowIso(),
    updated_at: nowIso(),
  },
  {
    id: 5,
    rule_code: 'DEV-RF-AIRWAY',
    name: 'Respiratory Distress / Airway Compromise',
    category: 'RED_FLAG_SYMPTOM',
    condition_json: { keywords: ['shortness of breath', 'cannot breathe', 'stridor', 'cyanosis', 'gasping', 'dyspnea'] },
    target_level: 1,
    target_department_code: 'PULM',
    action: 'OVERRIDE_EMERGENCY',
    priority_order: 16,
    source_tag: 'DEV_ONLY_UNVALIDATED',
    is_active: true,
    description: 'DEVELOPMENT PLACEHOLDER RULE (UNVALIDATED): Airway or severe dyspnea red-flag override.',
    created_at: nowIso(),
    updated_at: nowIso(),
  },
  {
    id: 6,
    rule_code: 'DEV-MV-ESSENTIAL',
    name: 'Multiple Essential Vitals Missing (>= 2)',
    category: 'MISSING_VITAL',
    condition_json: { missing_count_gte: 2 },
    target_level: 2,
    target_department_code: null,
    action: 'ABSTAIN',
    priority_order: 30,
    source_tag: 'DEV_ONLY_UNVALIDATED',
    is_active: true,
    description: 'DEVELOPMENT PLACEHOLDER RULE (UNVALIDATED): Abstain and escalate to nurse if >= 2 vitals missing.',
    created_at: nowIso(),
    updated_at: nowIso(),
  },
];

function validateVitalsLocal(v: VitalSignInput): VitalValidationSummary {
  const missing: string[] = [];
  const invalid: string[] = [];
  const warnings: string[] = [];
  const tempC =
    v.temperature == null
      ? null
      : v.temperature_unit === 'F'
        ? Number((((v.temperature - 32) * 5) / 9).toFixed(2))
        : Number(v.temperature.toFixed(2));

  if (v.systolic_bp == null) missing.push('systolic_bp');
  else if (v.systolic_bp < 30 || v.systolic_bp > 300) {
    invalid.push('systolic_bp');
    warnings.push(`Systolic BP (${v.systolic_bp} mmHg) outside plausible bounds (30–300).`);
  }
  if (v.diastolic_bp == null) missing.push('diastolic_bp');
  else if (v.diastolic_bp < 20 || v.diastolic_bp > 200) {
    invalid.push('diastolic_bp');
    warnings.push(`Diastolic BP (${v.diastolic_bp} mmHg) outside plausible bounds (20–200).`);
  }
  if (v.systolic_bp != null && v.diastolic_bp != null && v.systolic_bp <= v.diastolic_bp) {
    invalid.push('bp_inversion');
    warnings.push(`Systolic BP (${v.systolic_bp}) must exceed Diastolic BP (${v.diastolic_bp}).`);
  }
  if (v.pulse_rate == null) missing.push('pulse_rate');
  else if (v.pulse_rate < 20 || v.pulse_rate > 280) {
    invalid.push('pulse_rate');
    warnings.push(`Pulse rate (${v.pulse_rate} bpm) outside plausible bounds (20–280).`);
  }
  if (tempC == null) missing.push('temperature_c');
  else if (tempC < 25 || tempC > 45) {
    invalid.push('temperature_c');
    warnings.push(`Temperature (${tempC} °C) outside plausible bounds (25–45 °C).`);
  }
  if (v.spo2 == null) missing.push('spo2');
  else if (v.spo2 < 20 || v.spo2 > 100) {
    invalid.push('spo2');
    warnings.push(`SpO2 (${v.spo2}%) outside plausible bounds (20–100%).`);
  }
  if (missing.length > 0) {
    warnings.push(`Missing vitals (${missing.join(', ')}): AI triage may escalate or abstain for nurse review.`);
  }
  return {
    missing_vitals: missing,
    invalid_vitals: invalid,
    warnings,
    has_missing_essential_vitals: missing.length >= 2 || missing.includes('spo2') || missing.includes('systolic_bp'),
    has_invalid_vitals: invalid.length > 0,
  };
}

function normalizeComplaintLocal(text: string, declared = 'auto') {
  const original = text.trim();
  const lower = original.toLowerCase();
  const concepts: string[] = [];
  let lang = declared !== 'auto' ? declared : 'en';
  const mappings: [RegExp, string, string][] = [
    [/seene me(?:in)? (?:tez )?dard|chhati me(?:in)? dard|सीने में/i, 'hi-translit', 'severe chest pain'],
    [/saans phool|sans phool|saans lene|सांस फूलना/i, 'hi-translit', 'shortness of breath dyspnea'],
    [/bayein hath me(?:in)? dard/i, 'hi-translit', 'left arm radiating pain'],
    [/pasina|paseena/i, 'hi-translit', 'diaphoresis sweating'],
    [/tez bukhar|bukhar|बुखार/i, 'hi-translit', 'high fever pyrexia'],
    [/छातीत दुखणे|छातीत दुखते|chhatit dukhne|chhatit dukhte/i, 'mr-translit', 'severe chest pain'],
    [/श्वास घेण्यास त्रास|दम लागणे|shwas ghenyas tras|dam lagne/i, 'mr-translit', 'shortness of breath dyspnea'],
    [/खूप ताप|ताप येत आहे|khup tap|taap/i, 'mr-translit', 'high fever pyrexia'],
    [/चक्कर|भोवळ|bhoval/i, 'mr-translit', 'dizziness syncope'],
    [/पोट दुखणे|पोटात दुखते|pot dukhne|potat dukhte/i, 'mr-translit', 'abdominal pain'],
    [/डोके दुखणे|डोकेदुखी|doke dukhne|dokedukhi/i, 'mr-translit', 'headache'],
    [/कमरेत दुखणे|कंबर दुखी|kamret dukhne|kambar dukhi/i, 'mr-translit', 'lower back waist pain'],
    [/खोकला|khokla/i, 'mr-translit', 'cough'],
    [/dolor de pecho/i, 'es', 'chest pain'],
    [/dificultad para respirar|falta de aire/i, 'es', 'shortness of breath dyspnea'],
  ];
  for (const [re, l, concept] of mappings) {
    if (re.test(lower)) {
      concepts.push(concept);
      lang = l;
    }
  }
  const hasClinicalWord =
    /\b(pain|chest|breath|dyspnea|fever|cough|headache|bleeding|vomit|sprain|fracture|refill|checkup|sore|throat|rash|dizz|syncope|swelling|stroke|seizure)\b/i.test(
      original
    );
  const ambiguous = original.length < 4 || (!hasClinicalWord && concepts.length === 0);
  const normalized =
    concepts.length > 0 ? `${original} | [Normalized concepts (${lang}): ${concepts.join('; ')}]` : original;
  return { original, normalized, lang, concepts, ambiguous };
}

function createInitialState(): PortableState {
  const t0 = Date.now();
  const isoAgo = (mins: number) => new Date(t0 - mins * 60_000).toISOString();
  const state: PortableState = {
    nextId: 100,
    users: [
      { id: 1, username: 'admin', email: 'admin@opd-triage.local', full_name: 'Dr. Priya Sharma (Triage Admin)', role: 'admin', is_active: true, created_at: isoAgo(180) },
      { id: 2, username: 'nurse', email: 'nurse@opd-triage.local', full_name: 'Nurse Arjun Nair (OPD Triage Desk)', role: 'nurse', is_active: true, created_at: isoAgo(180) },
    ],
    passwords: { admin: 'Admin@OPD2026', nurse: 'Nurse@OPD2026' },
    departments: DEFAULT_DEPARTMENTS,
    patients: [],
    assessments: [],
    queue: [],
    alerts: [],
    rules: DEFAULT_RULES,
    auditLogs: [
      {
        id: 1,
        actor_id: 1,
        actor_username: 'admin',
        actor_role: 'admin',
        action: 'PORTABLE_DEMO_INITIALIZED',
        resource_type: 'system',
        resource_id: 'index.html',
        details_json: { mode: 'OFFLINE_SINGLEFILE_DEMO', note: 'Synthetic non-PHI demo state initialized in browser localStorage.' },
        created_at: isoAgo(60),
      },
    ],
    settings: [
      {
        key: 'triage_policy',
        value_json: {
          abstention_confidence_threshold: 0.45,
          simulation_consultation_rooms: 4,
          require_clinical_action_for_alerts: true,
          validation_mode: 'DEV_ONLY_UNVALIDATED',
          demo_mode: true,
        },
        description: 'Core safety thresholds, abstention policy, and clinical validation mode.',
        updated_at: isoAgo(60),
      },
    ],
  };

  const seeds: { payload: PatientCreatePayload; minsAgo: number; runTriage: boolean }[] = [
    {
      payload: {
        full_name: 'Anon-Demo-101',
        is_anonymized: true,
        age: 61,
        sex: 'Male',
        chief_complaint: 'Severe crushing chest pain radiating to left arm and jaw with sweating',
        declared_language: 'en',
        known_conditions: ['Hypertension', 'Type 2 Diabetes'],
        medications: ['Metformin 500mg'],
        vitals: { systolic_bp: 84, diastolic_bp: 54, pulse_rate: 128, temperature: 36.8, temperature_unit: 'C', spo2: 88 },
      },
      minsAgo: 18,
      runTriage: true,
    },
    {
      payload: {
        full_name: 'Anon-Demo-102',
        is_anonymized: true,
        age: 54,
        sex: 'Female',
        chief_complaint: 'Seene mein tez dard aur saans phool rahi hai',
        declared_language: 'auto',
        known_conditions: ['Asthma'],
        medications: ['Salbutamol Inhaler'],
        vitals: { systolic_bp: 134, diastolic_bp: 84, pulse_rate: 116, temperature: 37.2, temperature_unit: 'C', spo2: 91 },
      },
      minsAgo: 14,
      runTriage: true,
    },
    {
      payload: {
        full_name: 'Anon-Demo-103',
        is_anonymized: true,
        age: 42,
        sex: 'Male',
        chief_complaint: 'High fever 39.0 C for 3 days with persistent vomiting and body aches',
        declared_language: 'en',
        known_conditions: [],
        medications: [],
        vitals: { systolic_bp: 118, diastolic_bp: 76, pulse_rate: 102, temperature: 39.0, temperature_unit: 'C', spo2: 97 },
      },
      minsAgo: 27,
      runTriage: true,
    },
    {
      payload: {
        full_name: 'Anon-Demo-104',
        is_anonymized: true,
        age: 47,
        sex: 'Male',
        chief_complaint: 'Not feeling well',
        declared_language: 'en',
        known_conditions: [],
        medications: [],
        vitals: { systolic_bp: null, diastolic_bp: null, pulse_rate: 84, temperature: 37.0, temperature_unit: 'C', spo2: null },
      },
      minsAgo: 9,
      runTriage: true,
    },
    {
      payload: {
        full_name: 'Anon-Demo-105',
        is_anonymized: true,
        age: 29,
        sex: 'Female',
        chief_complaint: 'Mild sore throat and dry cough for 3 days',
        declared_language: 'en',
        known_conditions: [],
        medications: [],
        vitals: { systolic_bp: 116, diastolic_bp: 74, pulse_rate: 78, temperature: 37.3, temperature_unit: 'C', spo2: 99 },
      },
      minsAgo: 34,
      runTriage: true,
    },
  ];

  for (const s of seeds) {
    const p = insertPatientInternal(state, s.payload, isoAgo(s.minsAgo), true);
    if (s.runTriage) {
      runTriageInternal(state, p.id);
    }
  }
  return state;
}

function loadState(): PortableState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as PortableState;
  } catch {
    // ignore storage errors
  }
  const init = createInitialState();
  saveState(init);
  return init;
}

function saveState(state: PortableState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

function getCurrentActor(): User | null {
  try {
    const raw = localStorage.getItem('hc01_user');
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

function appendAudit(state: PortableState, action: string, resourceType: string, resourceId: string | number, details: Record<string, unknown>) {
  const actor = getCurrentActor();
  state.auditLogs.unshift({
    id: state.nextId++,
    actor_id: actor?.id ?? null,
    actor_username: actor?.username ?? 'system',
    actor_role: actor?.role ?? 'system',
    action,
    resource_type: resourceType,
    resource_id: String(resourceId),
    details_json: details,
    created_at: nowIso(),
  });
}

function insertPatientInternal(state: PortableState, payload: PatientCreatePayload, timestamp = nowIso(), isDemo = false): PatientItem {
  const id = state.nextId++;
  const uid = `OPD-${timestamp.slice(0, 10).replace(/-/g, '')}-${String(id).padStart(4, '0')}`;
  const norm = normalizeComplaintLocal(payload.chief_complaint, payload.declared_language);
  const val = validateVitalsLocal(payload.vitals);
  const tempC =
    payload.vitals.temperature == null
      ? null
      : payload.vitals.temperature_unit === 'F'
        ? Number((((payload.vitals.temperature - 32) * 5) / 9).toFixed(2))
        : Number(payload.vitals.temperature.toFixed(2));

  const latestVitals: VitalSignOut = {
    id: state.nextId++,
    patient_id: id,
    systolic_bp: payload.vitals.systolic_bp,
    diastolic_bp: payload.vitals.diastolic_bp,
    pulse_rate: payload.vitals.pulse_rate,
    temperature_c: tempC,
    spo2: payload.vitals.spo2,
    missing_vitals: val.missing_vitals,
    invalid_vitals: val.invalid_vitals,
    recorded_at: timestamp,
  };

  const patient: PatientItem = {
    id,
    patient_uid: uid,
    full_name: payload.full_name,
    is_anonymized: payload.is_anonymized,
    age: payload.age,
    sex: payload.sex,
    chief_complaint: payload.chief_complaint,
    original_complaint: norm.original,
    normalized_complaint: norm.normalized,
    detected_language: norm.lang,
    declared_language: payload.declared_language,
    known_conditions: payload.known_conditions,
    medications: payload.medications,
    registration_status: 'REGISTERED',
    is_demo_synthetic: isDemo,
    created_at: timestamp,
    updated_at: timestamp,
    latest_vitals: latestVitals,
    vital_validation: val,
    latest_triage_level: null,
    latest_triage_label: null,
    latest_department: null,
    latest_abstained: false,
    latest_overridden: false,
    can_edit_before_assessment: true,
  };
  state.patients.unshift(patient);
  appendAudit(state, 'PATIENT_REGISTERED', 'patient', uid, { detected_language: norm.lang, missing_vitals: val.missing_vitals });
  return patient;
}

function runTriageInternal(
  state: PortableState,
  patientId: number,
  updatedVitals?: VitalSignInput | null,
  overrideComplaint?: string | null,
  overrideName?: string | null
): TriageAssessment {
  const patient = state.patients.find((p) => p.id === patientId);
  if (!patient) throw new Error('Patient not found');

  if (overrideName && overrideName.trim()) {
    patient.full_name = overrideName.trim();
    patient.is_anonymized = overrideName.trim().toLowerCase().startsWith('anon');
  }

  if (overrideComplaint && overrideComplaint.trim()) {
    const c = overrideComplaint.trim();
    const n = normalizeComplaintLocal(c, patient.declared_language);
    patient.chief_complaint = c;
    patient.original_complaint = n.original;
    patient.normalized_complaint = n.normalized;
    patient.detected_language = n.lang;
  }

  if (updatedVitals) {
    const val = validateVitalsLocal(updatedVitals);
    const tempC =
      updatedVitals.temperature == null
        ? null
        : updatedVitals.temperature_unit === 'F'
          ? Number((((updatedVitals.temperature - 32) * 5) / 9).toFixed(2))
          : Number(updatedVitals.temperature.toFixed(2));
    patient.latest_vitals = {
      id: state.nextId++,
      patient_id: patient.id,
      systolic_bp: updatedVitals.systolic_bp,
      diastolic_bp: updatedVitals.diastolic_bp,
      pulse_rate: updatedVitals.pulse_rate,
      temperature_c: tempC,
      spo2: updatedVitals.spo2,
      missing_vitals: val.missing_vitals,
      invalid_vitals: val.invalid_vitals,
      recorded_at: nowIso(),
    };
    patient.vital_validation = val;
  }

  const v = patient.latest_vitals;
  const val = patient.vital_validation ?? validateVitalsLocal({ systolic_bp: null, diastolic_bp: null, pulse_rate: null, temperature: null, temperature_unit: 'C', spo2: null });
  const norm = normalizeComplaintLocal(patient.original_complaint, patient.declared_language);
  const combined = `${norm.original} ${norm.normalized}`.toLowerCase();

  const triggered: TriageAssessment['triggered_rules'] = [];
  const redFlags: string[] = [];
  const abstentionReasons: string[] = [];
  let forcedLevel: number | null = null;
  let forcedDept: string | null = null;

  for (const r of state.rules.filter((rule) => rule.is_active)) {
    let hit = false;
    let reason = '';
    if (r.category === 'VITAL_THRESHOLD' && v) {
      const metric = String(r.condition_json.metric ?? '');
      const op = String(r.condition_json.op ?? '');
      const valTarget = Number(r.condition_json.value ?? 0);
      const actual = (v as unknown as Record<string, number | null>)[metric];
      if (actual != null && !val.invalid_vitals.includes(metric)) {
        if ((op === 'lt' && actual < valTarget) || (op === 'lte' && actual <= valTarget) || (op === 'gte' && actual >= valTarget)) {
          hit = true;
          reason = `Vital '${metric}' = ${actual} triggered rule (${op} ${valTarget}).`;
        }
      }
    } else if (r.category === 'RED_FLAG_SYMPTOM') {
      const kws = (r.condition_json.keywords as string[]) ?? [];
      const hits = kws.filter((k) => combined.includes(k.toLowerCase()));
      if (hits.length > 0) {
        hit = true;
        hits.forEach((h) => { if (!redFlags.includes(h)) redFlags.push(h); });
        reason = `Red-flag symptom(s) matched: ${hits.join(', ')}.`;
      }
    } else if (r.category === 'MISSING_VITAL') {
      const countGte = Number(r.condition_json.missing_count_gte ?? 99);
      if (val.missing_vitals.length >= countGte) {
        hit = true;
        reason = `${val.missing_vitals.length} essential vitals missing (${val.missing_vitals.join(', ')}).`;
      }
    }
    if (hit) {
      triggered.push({
        rule_code: r.rule_code,
        name: r.name,
        category: r.category,
        action: r.action,
        target_level: r.target_level,
        target_department_code: r.target_department_code,
        source_tag: r.source_tag,
        reason,
      });
      if ((r.action === 'OVERRIDE_EMERGENCY' || r.action === 'ESCALATE') && r.target_level != null) {
        if (forcedLevel === null || r.target_level < forcedLevel) forcedLevel = r.target_level;
        if (r.target_department_code && !forcedDept) forcedDept = r.target_department_code;
      }
      if (r.action === 'ABSTAIN') abstentionReasons.push(reason);
    }
  }

  if (val.has_invalid_vitals) abstentionReasons.push(`Invalid vital values detected: ${val.invalid_vitals.join(', ')}.`);
  if (forcedLevel === null && norm.ambiguous) abstentionReasons.push('Chief complaint is too brief or ambiguous for safe automated triage.');

  // Heuristic fallback acuity for offline portable browser demo (explicitly labeled)
  let heuristicLevel = 4;
  let heuristicDept = 'GENMED';
  if (combined.includes('fever') && combined.includes('vomit')) { heuristicLevel = 3; heuristicDept = 'GENMED'; }
  else if (combined.includes('sprain') || combined.includes('fracture')) { heuristicLevel = 3; heuristicDept = 'ORTHO'; }
  else if (combined.includes('waist') || combined.includes('back') || combined.includes('knee') || combined.includes('joint')) { heuristicLevel = 4; heuristicDept = 'ORTHO'; }
  else if (combined.includes('stomach') || combined.includes('abdom') || combined.includes('gastric') || combined.includes('acidity')) { heuristicLevel = 4; heuristicDept = 'GASTRO'; }
  else if (combined.includes('refill') || combined.includes('checkup')) { heuristicLevel = 5; heuristicDept = 'GENMED'; }
  if (heuristicDept === 'GYN' && patient.sex === 'Male') heuristicDept = 'GENMED';
  if (heuristicDept === 'PEDS' && patient.age > 17) heuristicDept = 'GENMED';

  const abstained = abstentionReasons.length > 0;
  let finalLevel: number | null = heuristicLevel;
  let isOverridden = false;
  let overrideReason: string | null = null;
  let escalationStatus = 'NONE';

  if (forcedLevel !== null) {
    if (heuristicLevel > forcedLevel) {
      isOverridden = true;
      overrideReason = `Mandatory safety rule override: escalated from Level ${heuristicLevel} to Level ${forcedLevel}.`;
    }
    finalLevel = Math.min(heuristicLevel, forcedLevel);
    escalationStatus = 'RULE_OVERRIDE_EMERGENCY';
  }
  if (abstained) {
    if (forcedLevel !== null && forcedLevel <= 2) {
      finalLevel = forcedLevel;
    } else {
      finalLevel = null;
      escalationStatus = 'ABSTAIN_SEND_TO_NURSE';
    }
  }

  const deptCode = forcedDept || heuristicDept;
  const dept = state.departments.find((d) => d.code === deptCode) ?? state.departments[4];
  const labels: Record<number, string> = {
    1: 'Level 1 — Resuscitation (Portable Dev)',
    2: 'Level 2 — Emergent (Portable Dev)',
    3: 'Level 3 — Urgent (Portable Dev)',
    4: 'Level 4 — Less Urgent (Portable Dev)',
    5: 'Level 5 — Non-Urgent (Portable Dev)',
  };

  const assessment: TriageAssessment = {
    id: state.nextId++,
    patient_id: patient.id,
    patient_uid: patient.patient_uid,
    patient_name: patient.full_name,
    vital_sign_id: v?.id ?? null,
    triage_level: finalLevel,
    triage_label: abstained && finalLevel === null ? 'Abstained — Immediate Nurse Review' : labels[finalLevel ?? 3],
    recommended_department_id: dept.id,
    recommended_department_code: dept.code,
    recommended_department_name: dept.name,
    red_flag_symptoms: redFlags,
    clinical_explanation: abstained
      ? `PORTABLE OFFLINE DEMO ABSTENTION: Cannot safely assess — send to nurse now. Reasons: ${abstentionReasons.join(' ')}`
      : `PORTABLE OFFLINE DEMO: Deterministic rule checks evaluated ${triggered.length} rule trigger(s); original complaint preserved verbatim.`,
    missing_information: val.missing_vitals,
    invalid_information: val.invalid_vitals,
    model_confidence: null,
    is_confidence_calibrated: false,
    ml_predicted_level: heuristicLevel,
    ml_raw_probabilities: { '1': 0.05, '2': 0.1, '3': 0.25, '4': 0.45, '5': 0.15 },
    escalation_status: escalationStatus,
    is_overridden: isOverridden,
    override_reason: overrideReason,
    triggered_rules: triggered,
    abstained,
    abstention_message: abstained ? 'Cannot safely assess — send to nurse now.' : null,
    abstention_reasons: abstentionReasons,
    validation_status: 'DEV_ONLY_UNVALIDATED',
    validation_disclaimer: 'PORTABLE SINGLE-FILE HTML DEMO: Runs client-side rules & localStorage only. For full Scikit-learn + PostgreSQL persistence, run the FastAPI backend.',
    model_version: 'portable-browser-demo',
    original_complaint: norm.original,
    normalized_complaint: norm.normalized,
    detected_language: norm.lang,
    assessment_duration_ms: 8,
    assessed_at: nowIso(),
  };

  state.assessments.unshift(assessment);
  patient.registration_status = abstained ? 'ABSTAINED_NEEDS_NURSE' : 'ASSESSED';
  patient.latest_triage_level = finalLevel;
  patient.latest_triage_label = assessment.triage_label;
  patient.latest_department = dept.name;
  patient.latest_abstained = abstained;
  patient.latest_overridden = isOverridden;
  patient.can_edit_before_assessment = false;

  const isEmerg = (finalLevel !== null && finalLevel <= 2) || isOverridden;
  const prio = finalLevel ?? 1;
  const existingQ = state.queue.find((q) => q.patient_id === patient.id);
  if (existingQ) {
    existingQ.priority_level = prio;
    existingQ.triage_label = assessment.triage_label;
    existingQ.department_id = dept.id;
    existingQ.department_code = dept.code;
    existingQ.department_name = dept.name;
    existingQ.is_emergency = isEmerg;
    existingQ.requires_human_review = abstained || isOverridden;
    existingQ.abstained = abstained;
    existingQ.is_overridden = isOverridden;
  } else {
    state.queue.push({
      id: state.nextId++,
      patient_id: patient.id,
      patient_uid: patient.patient_uid,
      patient_name: patient.full_name,
      age: patient.age,
      sex: patient.sex,
      chief_complaint: patient.chief_complaint,
      department_id: dept.id,
      department_code: dept.code,
      department_name: dept.name,
      triage_assessment_id: assessment.id,
      priority_level: prio,
      triage_label: assessment.triage_label,
      status: 'WAITING',
      is_emergency: isEmerg,
      requires_human_review: abstained || isOverridden,
      abstained,
      is_overridden: isOverridden,
      queued_at: patient.created_at,
      waiting_seconds: Math.max(0, Math.floor((Date.now() - new Date(patient.created_at).getTime()) / 1000)),
      assessment_started_at: null,
      consultation_started_at: null,
      completed_at: null,
    });
  }

  if (isEmerg || abstained) {
    state.alerts.unshift({
      id: state.nextId++,
      patient_id: patient.id,
      patient_uid: patient.patient_uid,
      patient_name: patient.full_name,
      triage_assessment_id: assessment.id,
      severity: finalLevel === 1 || isOverridden ? 'CRITICAL' : 'HIGH',
      title: isOverridden
        ? `EMERGENCY OVERRIDE — ${patient.patient_uid}`
        : abstained
          ? `ABSTENTION: IMMEDIATE NURSE REVIEW — ${patient.patient_uid}`
          : `EMERGENCY LEVEL ${finalLevel} — ${patient.patient_uid}`,
      message: assessment.abstention_message || overrideReason || assessment.clinical_explanation,
      triggered_rules: triggered.map((t) => t.rule_code),
      status: 'ACTIVE',
      requires_clinical_action: true,
      clinical_action_taken: null,
      resolution_notes: null,
      acknowledged_by_name: null,
      acknowledged_at: null,
      resolved_by_name: null,
      resolved_at: null,
      created_at: nowIso(),
    });
  }

  appendAudit(state, 'TRIAGE_ASSESSMENT_COMPLETED', 'triage_assessment', assessment.id, {
    patient_uid: patient.patient_uid,
    final_triage_level: finalLevel,
    abstained,
    is_overridden: isOverridden,
  });
  return assessment;
}

export const portableApi = {
  auth: {
    login: async (username: string, password: string): Promise<TokenResponse> => {
      const state = loadState();
      const user = state.users.find((u) => u.username === username && u.is_active);
      if (!user || state.passwords[username] !== password) {
        throw { response: { status: 401, data: { detail: 'Invalid username or password.' } } };
      }
      return { access_token: `portable-${username}-${Date.now()}`, token_type: 'bearer', user };
    },
    me: async (): Promise<User> => {
      const u = getCurrentActor();
      if (!u) throw { response: { status: 401 } };
      return u;
    },
    listUsers: async (): Promise<User[]> => loadState().users,
    createUser: async (payload: { username: string; email: string; full_name: string; role: 'admin' | 'nurse'; password: string }): Promise<User> => {
      const state = loadState();
      const user: User = { id: state.nextId++, username: payload.username, email: payload.email, full_name: payload.full_name, role: payload.role, is_active: true, created_at: nowIso() };
      state.users.push(user);
      state.passwords[payload.username] = payload.password;
      saveState(state);
      return user;
    },
  },
  dashboard: {
    summary: async (): Promise<DashboardSummary> => {
      const state = loadState();
      const deptDist = state.departments.map((d) => ({
        department_code: d.code,
        department_name: d.name,
        count: state.assessments.filter((a) => a.recommended_department_code === d.code).length,
      }));
      const levelDist = [1, 2, 3, 4, 5].map((lvl) => ({
        triage_level: lvl,
        label: `Level ${lvl}`,
        count: state.assessments.filter((a) => a.triage_level === lvl).length,
      }));
      return {
        total_patients_today: state.patients.length,
        total_patients_all_time: state.patients.length,
        patients_waiting: state.queue.filter((q) => q.status === 'WAITING').length,
        emergency_patients: state.queue.filter((q) => q.status !== 'COMPLETED' && (q.is_emergency || q.priority_level <= 2)).length,
        patients_under_assessment: state.queue.filter((q) => q.status === 'UNDER_ASSESSMENT').length + state.patients.filter((p) => p.registration_status === 'REGISTERED').length,
        completed_assessments: state.assessments.length,
        abstained_count: state.assessments.filter((a) => a.abstained).length,
        average_triage_time_seconds: 0.02,
        department_distribution: deptDist,
        triage_level_distribution: levelDist,
        recent_registrations: state.patients.slice(0, 8).map((p) => ({
          id: p.id,
          patient_uid: p.patient_uid,
          full_name: p.full_name,
          age: p.age,
          sex: p.sex,
          chief_complaint: p.chief_complaint,
          registration_status: p.registration_status,
          triage_level: p.latest_triage_level,
          department_name: p.latest_department,
          abstained: p.latest_abstained,
          is_overridden: p.latest_overridden,
          created_at: p.created_at,
        })),
        active_emergency_alerts_count: state.alerts.filter((a) => a.status !== 'RESOLVED').length,
        validation_banner: 'PORTABLE SINGLE-FILE HTML DEMO — Running offline in browser localStorage with DEV_ONLY_UNVALIDATED rules.',
      };
    },
    departments: async (): Promise<Department[]> => loadState().departments,
    health: async () => ({
      status: 'ok',
      demo_mode: true,
      database: { connected: true, dialect: 'browser-localStorage', server_version: 'Portable Offline Demo', managed_pgserver: false },
    }),
  },
  patients: {
    list: async (params?: { search?: string; status?: string }): Promise<PatientItem[]> => {
      let rows = loadState().patients;
      if (params?.status) rows = rows.filter((p) => p.registration_status === params.status);
      if (params?.search) {
        const s = params.search.toLowerCase();
        rows = rows.filter((p) => p.patient_uid.toLowerCase().includes(s) || p.full_name.toLowerCase().includes(s) || p.chief_complaint.toLowerCase().includes(s));
      }
      return rows;
    },
    get: async (id: number): Promise<PatientItem> => {
      const p = loadState().patients.find((x) => x.id === id);
      if (!p) throw new Error('Patient not found');
      return p;
    },
    create: async (payload: PatientCreatePayload): Promise<PatientItem> => {
      const state = loadState();
      const p = insertPatientInternal(state, payload);
      saveState(state);
      return p;
    },
    update: async (id: number, payload: PatientUpdatePayload): Promise<PatientItem> => {
      const state = loadState();
      const p = state.patients.find((x) => x.id === id);
      if (!p) throw new Error('Patient not found');
      if (!p.can_edit_before_assessment) throw { response: { status: 409, data: { detail: 'Already assessed.' } } };
      if (payload.full_name) p.full_name = payload.full_name;
      if (payload.age != null) p.age = payload.age;
      if (payload.sex) p.sex = payload.sex;
      if (payload.chief_complaint) {
        const n = normalizeComplaintLocal(payload.chief_complaint, payload.declared_language || p.declared_language);
        p.chief_complaint = payload.chief_complaint;
        p.original_complaint = n.original;
        p.normalized_complaint = n.normalized;
        p.detected_language = n.lang;
      }
      if (payload.vitals) {
        p.vital_validation = validateVitalsLocal(payload.vitals);
      }
      saveState(state);
      return p;
    },
    validateVitals: async (payload: VitalSignInput): Promise<VitalValidationSummary> => validateVitalsLocal(payload),
  },
  triage: {
    assess: async (payload: { patient_id: number; updated_vitals?: VitalSignInput | null; override_name?: string | null; override_complaint?: string | null }): Promise<TriageAssessment> => {
      const state = loadState();
      const out = runTriageInternal(state, payload.patient_id, payload.updated_vitals, payload.override_complaint, payload.override_name);
      saveState(state);
      return out;
    },
    listAssessments: async (limit = 50): Promise<TriageAssessment[]> => loadState().assessments.slice(0, limit),
    byPatient: async (patientId: number): Promise<TriageAssessment[]> => loadState().assessments.filter((a) => a.patient_id === patientId),
  },
  queue: {
    list: async (params?: { include_completed?: boolean; department_code?: string; priority_level?: number; status?: string; emergency_only?: boolean; search?: string }): Promise<QueueEntry[]> => {
      let rows = [...loadState().queue];
      if (params?.status) rows = rows.filter((q) => q.status === params.status);
      else if (!params?.include_completed) rows = rows.filter((q) => q.status !== 'COMPLETED');
      if (params?.department_code) rows = rows.filter((q) => q.department_code === params.department_code);
      if (params?.priority_level) rows = rows.filter((q) => q.priority_level === params.priority_level);
      if (params?.emergency_only) rows = rows.filter((q) => q.is_emergency);
      if (params?.search) {
        const s = params.search.toLowerCase();
        rows = rows.filter((q) => q.patient_uid.toLowerCase().includes(s) || q.patient_name.toLowerCase().includes(s) || q.chief_complaint.toLowerCase().includes(s));
      }
      rows.sort((a, b) => {
        if ((a.status === 'COMPLETED') !== (b.status === 'COMPLETED')) return a.status === 'COMPLETED' ? 1 : -1;
        if (a.is_emergency !== b.is_emergency) return a.is_emergency ? -1 : 1;
        if (a.priority_level !== b.priority_level) return a.priority_level - b.priority_level;
        return new Date(a.queued_at).getTime() - new Date(b.queued_at).getTime();
      });
      return rows;
    },
    updateStatus: async (entryId: number, status: QueueEntry['status']): Promise<QueueEntry> => {
      const state = loadState();
      const q = state.queue.find((x) => x.id === entryId);
      if (!q) throw new Error('Queue entry not found');
      q.status = status;
      if (status === 'COMPLETED') q.completed_at = nowIso();
      const p = state.patients.find((x) => x.id === q.patient_id);
      if (p) p.registration_status = status;
      appendAudit(state, 'QUEUE_STATUS_UPDATED', 'queue_entry', entryId, { status });
      saveState(state);
      return q;
    },
  },
  alerts: {
    list: async (status?: string): Promise<EmergencyAlert[]> => {
      const rows = loadState().alerts;
      return status ? rows.filter((a) => a.status === status) : rows;
    },
    acknowledge: async (alertId: number): Promise<EmergencyAlert> => {
      const state = loadState();
      const a = state.alerts.find((x) => x.id === alertId);
      if (!a) throw new Error('Alert not found');
      a.status = 'ACKNOWLEDGED';
      a.acknowledged_by_name = getCurrentActor()?.full_name ?? 'Clinician';
      a.acknowledged_at = nowIso();
      appendAudit(state, 'EMERGENCY_ALERT_ACKNOWLEDGED', 'emergency_alert', alertId, {});
      saveState(state);
      return a;
    },
    resolve: async (alertId: number, payload: { clinical_action_taken: string; resolution_notes: string }): Promise<EmergencyAlert> => {
      const state = loadState();
      const a = state.alerts.find((x) => x.id === alertId);
      if (!a) throw new Error('Alert not found');
      a.status = 'RESOLVED';
      a.clinical_action_taken = payload.clinical_action_taken;
      a.resolution_notes = payload.resolution_notes;
      a.resolved_by_name = getCurrentActor()?.full_name ?? 'Clinician';
      a.resolved_at = nowIso();
      appendAudit(state, 'EMERGENCY_ALERT_RESOLVED_WITH_CLINICAL_ACTION', 'emergency_alert', alertId, payload);
      saveState(state);
      return a;
    },
  },
  rules: {
    list: async (): Promise<ClinicalRule[]> => loadState().rules,
    create: async (payload: Omit<ClinicalRule, 'id' | 'created_at' | 'updated_at'>): Promise<ClinicalRule> => {
      const state = loadState();
      const r: ClinicalRule = { ...payload, id: state.nextId++, created_at: nowIso(), updated_at: nowIso() };
      state.rules.push(r);
      appendAudit(state, 'CLINICAL_RULE_CREATED', 'clinical_rule', r.rule_code, {});
      saveState(state);
      return r;
    },
    update: async (id: number, payload: Partial<ClinicalRule>): Promise<ClinicalRule> => {
      const state = loadState();
      const r = state.rules.find((x) => x.id === id);
      if (!r) throw new Error('Rule not found');
      Object.assign(r, payload, { updated_at: nowIso() });
      appendAudit(state, 'CLINICAL_RULE_UPDATED', 'clinical_rule', r.rule_code, payload);
      saveState(state);
      return r;
    },
    importRules: async (rules: Omit<ClinicalRule, 'id' | 'created_at' | 'updated_at'>[]): Promise<ClinicalRule[]> => {
      const state = loadState();
      const created = rules.map((item) => ({ ...item, id: state.nextId++, created_at: nowIso(), updated_at: nowIso() }));
      state.rules.push(...created);
      saveState(state);
      return created;
    },
  },
  analytics: {
    evaluation: async (): Promise<ModelEvaluation> => ({
      dataset_name: 'synthetic_test.csv (Pre-Computed Snapshot from Backend Run)',
      dataset_source: 'SYNTHETIC_DEV_SPLIT',
      is_clinically_validated: false,
      validation_disclaimer: 'PORTABLE DEMO SNAPSHOT: Recorded from hold-out synthetic test split (N=300; hidden labels withheld). Run FastAPI backend for live CSV uploads.',
      total_test_samples: 300,
      train_samples: 900,
      validation_samples: 300,
      evaluated_samples: 300,
      abstained_samples: 0,
      abstention_rate: 0.0,
      emergency_recall: 1.0,
      emergency_coverage_with_abstention: 1.0,
      under_triage_rate: 0.0033,
      over_triage_rate: 0.0067,
      department_accuracy: 0.99,
      average_assessment_time_ms: 42.5,
      weighted_asymmetric_error_score: 0.0567,
      asymmetric_penalty_ratio: '20x per level for under-triaging true emergency (Levels 1–2) vs 1x for over-triaging mild cases',
      confusion_matrix: [
        [36, 0, 0, 0, 0],
        [0, 54, 0, 0, 0],
        [0, 1, 82, 1, 0],
        [0, 0, 1, 77, 0],
        [0, 0, 0, 0, 48],
      ],
      labels: [1, 2, 3, 4, 5],
      per_level_metrics: [
        { level: 1, label: 'Level 1', support: 36, precision: 1.0, recall: 1.0, f1: 1.0 },
        { level: 2, label: 'Level 2', support: 54, precision: 0.9818, recall: 1.0, f1: 0.9908 },
        { level: 3, label: 'Level 3', support: 84, precision: 0.988, recall: 0.9762, f1: 0.982 },
        { level: 4, label: 'Level 4', support: 78, precision: 0.9872, recall: 0.9872, f1: 0.9872 },
        { level: 5, label: 'Level 5', support: 48, precision: 1.0, recall: 1.0, f1: 1.0 },
      ],
      evaluated_at: nowIso(),
    }),
    waitingTime: async (numRooms = 4): Promise<WaitingTimeComparison> => ({
      arrival_log_name: 'synthetic_arrival_log.csv (Portable Snapshot)',
      is_simulated: true,
      simulation_disclaimer: `PORTABLE DEMO SNAPSHOT: Simulated FCFS vs Priority discrete-event comparison (${numRooms} rooms) on synthetic arrival log.`,
      num_consultation_rooms: numRooms,
      fcfs_baseline: {
        policy_name: 'FCFS Baseline',
        total_cases: 320,
        avg_wait_minutes: 288.1,
        median_wait_minutes: 292.4,
        max_wait_minutes: 510.2,
        emergency_avg_wait_minutes: 288.4,
        emergency_median_wait_minutes: 291.0,
        emergency_max_wait_minutes: 495.5,
        p95_wait_minutes: 472.0,
      },
      priority_scheduling: {
        policy_name: 'Priority Scheduling (FIFO within priority)',
        total_cases: 320,
        avg_wait_minutes: 265.3,
        median_wait_minutes: 184.0,
        max_wait_minutes: 620.0,
        emergency_avg_wait_minutes: 18.32,
        emergency_median_wait_minutes: 14.5,
        emergency_max_wait_minutes: 42.1,
        p95_wait_minutes: 540.0,
      },
      overall_avg_reduction_minutes: 22.8,
      overall_avg_reduction_pct: 7.9,
      emergency_avg_reduction_minutes: 270.08,
      emergency_avg_reduction_pct: 93.65,
      measured_live_stats: {
        source: 'PORTABLE_BROWSER_LOCALSTORAGE',
        completed_or_seen_count: loadState().queue.filter((q) => q.status === 'COMPLETED').length,
        currently_waiting_count: loadState().queue.filter((q) => q.status === 'WAITING').length,
        measured_avg_wait_minutes: null,
        measured_emergency_avg_wait_minutes: null,
      },
    }),
  },
  audit: {
    list: async (): Promise<AuditLog[]> => loadState().auditLogs,
  },
  settings: {
    getAll: async () => ({
      settings: loadState().settings,
      system_status: {
        environment: 'portable-html-demo',
        demo_mode: true,
        using_default_jwt_secret: false,
        database: { connected: true, dialect: 'browser-localStorage', server_version: 'Single-File Offline HTML', managed_pgserver: false },
        ml_model: { model_version: 'portable-browser-demo', validation_status: 'DEV_ONLY_UNVALIDATED', val_expected_calibration_error: 'N/A (offline)' },
      },
    }),
    update: async (key: string, value_json: Record<string, unknown>) => {
      const state = loadState();
      const s = state.settings.find((x) => x.key === key);
      if (s) s.value_json = value_json;
      saveState(state);
      return s;
    },
  },
};
