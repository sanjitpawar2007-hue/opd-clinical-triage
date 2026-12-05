import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPlus,
  Languages,
  ShieldAlert,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import { patientsApi } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import type { PatientItem, VitalSignInput, VitalValidationSummary } from '../types';

const registrationSchema = z.object({
  full_name: z.string().trim().min(1, 'Patient name or anonymized identifier is required').max(128),
  is_anonymized: z.boolean(),
  age: z
    .string()
    .trim()
    .min(1, 'Age is required')
    .refine((val) => {
      const n = Number(val);
      return Number.isFinite(n) && Number.isInteger(n) && n >= 0 && n <= 120;
    }, 'Age must be an integer between 0 and 120'),
  sex: z.enum(['Male', 'Female', 'Other', 'Unknown']),
  systolic_bp: z.string(),
  diastolic_bp: z.string(),
  pulse_rate: z.string(),
  temperature: z.string(),
  temperature_unit: z.enum(['C', 'F']),
  spo2: z.string(),
  chief_complaint: z
    .string()
    .trim()
    .min(2, 'Chief complaint is required (minimum 2 characters)')
    .max(2000),
  known_conditions_text: z.string(),
  medications_text: z.string(),
  declared_language: z.string(),
});

type RegistrationFormValues = z.infer<typeof registrationSchema>;

function parseOptNum(raw?: string): number | null {
  if (!raw || raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

const DEMO_PRESETS: { label: string; values: Partial<RegistrationFormValues> }[] = [
  {
    label: 'Critical Cardiac (Override Demo)',
    values: {
      full_name: 'Anon-Case-Cardiac',
      is_anonymized: true,
      age: '63',
      sex: 'Male',
      systolic_bp: '85',
      diastolic_bp: '55',
      pulse_rate: '132',
      temperature: '36.9',
      temperature_unit: 'C',
      spo2: '88',
      chief_complaint: 'Severe crushing chest pain radiating to left arm and jaw with sweating',
      known_conditions_text: 'Hypertension, Coronary Artery Disease',
      medications_text: 'Aspirin 81mg, Atorvastatin 20mg',
      declared_language: 'en',
    },
  },
  {
    label: 'Multilingual Hinglish Complaint',
    values: {
      full_name: 'Anon-Case-Hinglish',
      is_anonymized: true,
      age: '52',
      sex: 'Female',
      systolic_bp: '138',
      diastolic_bp: '86',
      pulse_rate: '112',
      temperature: '38.4',
      temperature_unit: 'C',
      spo2: '92',
      chief_complaint: 'Seene mein tez dard aur saans phool rahi hai, pasina aa raha hai',
      known_conditions_text: 'Asthma',
      medications_text: 'Salbutamol inhaler',
      declared_language: 'auto',
    },
  },
  {
    label: 'Multilingual Marathi Complaint',
    values: {
      full_name: 'Anon-Case-Marathi',
      is_anonymized: true,
      age: '48',
      sex: 'Male',
      systolic_bp: '132',
      diastolic_bp: '84',
      pulse_rate: '108',
      temperature: '37.8',
      temperature_unit: 'C',
      spo2: '93',
      chief_complaint: 'छातीत दुखणे आणि श्वास घेण्यास त्रास होत आहे',
      known_conditions_text: 'Hypertension',
      medications_text: 'Amlodipine 5mg',
      declared_language: 'mr',
    },
  },
  {
    label: 'Missing Vitals (Abstention Demo)',
    values: {
      full_name: 'Anon-Case-Abstain',
      is_anonymized: true,
      age: '44',
      sex: 'Male',
      systolic_bp: '',
      diastolic_bp: '',
      pulse_rate: '86',
      temperature: '',
      temperature_unit: 'C',
      spo2: '',
      chief_complaint: 'Not feeling well',
      known_conditions_text: '',
      medications_text: '',
      declared_language: 'en',
    },
  },
];

export const PatientRegistrationPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editPatientId = searchParams.get('edit');
  const { t } = useLanguage();

  const [vitalValidation, setVitalValidation] = useState<VitalValidationSummary | null>(null);
  const [savedPatient, setSavedPatient] = useState<PatientItem | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loadingEdit, setLoadingEdit] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<RegistrationFormValues>({
    resolver: zodResolver(registrationSchema),
    defaultValues: {
      full_name: '',
      is_anonymized: false,
      age: '',
      sex: 'Male',
      systolic_bp: '',
      diastolic_bp: '',
      pulse_rate: '',
      temperature: '',
      temperature_unit: 'C',
      spo2: '',
      chief_complaint: '',
      known_conditions_text: '',
      medications_text: '',
      declared_language: 'auto',
    },
  });

  // Load existing patient when editing before assessment
  useEffect(() => {
    if (!editPatientId) return;
    setLoadingEdit(true);
    patientsApi
      .get(Number(editPatientId))
      .then((p) => {
        if (!p.can_edit_before_assessment) {
          setSubmitError('This patient already completed triage and can no longer be edited in pre-assessment mode.');
        }
        reset({
          full_name: p.full_name,
          is_anonymized: p.is_anonymized,
          age: String(p.age),
          sex: (p.sex as 'Male' | 'Female' | 'Other' | 'Unknown') || 'Unknown',
          systolic_bp: p.latest_vitals?.systolic_bp != null ? String(p.latest_vitals.systolic_bp) : '',
          diastolic_bp: p.latest_vitals?.diastolic_bp != null ? String(p.latest_vitals.diastolic_bp) : '',
          pulse_rate: p.latest_vitals?.pulse_rate != null ? String(p.latest_vitals.pulse_rate) : '',
          temperature: p.latest_vitals?.temperature_c != null ? String(p.latest_vitals.temperature_c) : '',
          temperature_unit: 'C',
          spo2: p.latest_vitals?.spo2 != null ? String(p.latest_vitals.spo2) : '',
          chief_complaint: p.original_complaint,
          known_conditions_text: p.known_conditions.join(', '),
          medications_text: p.medications.join(', '),
          declared_language: p.declared_language || 'auto',
        });
      })
      .catch(() => setSubmitError('Could not load patient record for editing.'))
      .finally(() => setLoadingEdit(false));
  }, [editPatientId, reset]);

  const sbpVal = watch('systolic_bp');
  const dbpVal = watch('diastolic_bp');
  const hrVal = watch('pulse_rate');
  const tempVal = watch('temperature');
  const tempUnit = watch('temperature_unit');
  const spo2Val = watch('spo2');

  // Debounced live vital validation via backend API
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const payload: VitalSignInput = {
        systolic_bp: parseOptNum(sbpVal),
        diastolic_bp: parseOptNum(dbpVal),
        pulse_rate: parseOptNum(hrVal),
        temperature: parseOptNum(tempVal),
        temperature_unit: tempUnit,
        spo2: parseOptNum(spo2Val),
      };
      patientsApi
        .validateVitals(payload)
        .then(setVitalValidation)
        .catch(() => {});
    }, 250);
    return () => window.clearTimeout(timer);
  }, [sbpVal, dbpVal, hrVal, tempVal, tempUnit, spo2Val]);

  const applyPreset = (values: Partial<RegistrationFormValues>) => {
    Object.entries(values).forEach(([k, v]) => {
      setValue(k as keyof RegistrationFormValues, v as never, { shouldValidate: true });
    });
    setSavedPatient(null);
  };

  const generateAnonId = () => {
    const rand = Math.floor(1000 + Math.random() * 9000);
    setValue('full_name', `Anon-${rand}`, { shouldValidate: true });
    setValue('is_anonymized', true);
  };

  const onSubmit = async (values: RegistrationFormValues) => {
    setSubmitError(null);
    const vitals: VitalSignInput = {
      systolic_bp: parseOptNum(values.systolic_bp),
      diastolic_bp: parseOptNum(values.diastolic_bp),
      pulse_rate: parseOptNum(values.pulse_rate),
      temperature: parseOptNum(values.temperature),
      temperature_unit: values.temperature_unit,
      spo2: parseOptNum(values.spo2),
    };

    const conditions = values.known_conditions_text
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const meds = values.medications_text
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      let saved: PatientItem;
      if (editPatientId) {
        saved = await patientsApi.update(Number(editPatientId), {
          full_name: values.full_name,
          is_anonymized: values.is_anonymized,
          age: Number(values.age),
          sex: values.sex,
          chief_complaint: values.chief_complaint,
          declared_language: values.declared_language,
          known_conditions: conditions,
          medications: meds,
          vitals,
        });
      } else {
        saved = await patientsApi.create({
          full_name: values.full_name,
          is_anonymized: values.is_anonymized,
          age: Number(values.age),
          sex: values.sex,
          chief_complaint: values.chief_complaint,
          declared_language: values.declared_language,
          known_conditions: conditions,
          medications: meds,
          vitals,
        });
      }
      setSavedPatient(saved);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        'Failed to save patient intake record.';
      setSubmitError(msg);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            {editPatientId ? 'Edit Pre-Assessment Patient Intake' : t('reg_title')}
          </h1>
          <p className="text-sm text-slate-500">
            {t('reg_subtitle')}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600">
          Patient ID: <span className="font-mono font-semibold text-slate-900">Auto-assigned (OPD-YYYYMMDD-XXXX)</span>
        </div>
      </div>

      {/* Quick Demo Scenario Fillers */}
      {!editPatientId && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <Sparkles className="h-3.5 w-3.5 text-[#0B5E57]" />
            Quick Test Scenarios:
          </span>
          {DEMO_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => applyPreset(preset.values)}
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              {preset.label}
            </button>
          ))}
        </div>
      )}

      {/* Successful Registration Confirmation */}
      {savedPatient && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-600" />
              <div>
                <h2 className="text-sm font-semibold text-emerald-950">
                  Patient Intake Registered —{' '}
                  <span className="font-mono">{savedPatient.patient_uid}</span>
                </h2>
                <p className="mt-1 text-xs text-emerald-800">
                  {savedPatient.full_name} ({savedPatient.age}y {savedPatient.sex}) · Detected Language:{' '}
                  <span className="font-mono">{savedPatient.detected_language}</span>
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => navigate(`/triage/${savedPatient.id}`)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Stethoscope className="h-3.5 w-3.5" />
                Run AI Triage Assessment
              </button>
              <button
                type="button"
                onClick={() => navigate(`/register?edit=${savedPatient.id}`)}
                className="rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
              >
                Edit Before Assessment
              </button>
              <button
                type="button"
                onClick={() => {
                  setSavedPatient(null);
                  reset();
                  navigate('/register');
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Register Another
              </button>
            </div>
          </div>
        </div>
      )}

      {submitError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
          {submitError}
        </div>
      )}

      {loadingEdit ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading patient record...
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          {/* Demographics Section */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-sm font-semibold text-slate-900">{t('reg_sec1')}</h2>
              <span className="text-xs text-slate-400">
                <span className="text-red-600">*</span> Required fields
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <div className="md:col-span-2">
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    {t('field_patient_name')} <span className="text-red-600">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={generateAnonId}
                    className="text-[11px] font-semibold text-[#0B5E57] hover:underline"
                  >
                    {t('field_use_anon')}
                  </button>
                </div>
                <input
                  type="text"
                  {...register('full_name')}
                  placeholder="Enter patient full name (e.g. Rahul Sharma) or Anon ID"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B5E57] focus:outline-none"
                />
                {errors.full_name && (
                  <p className="mt-1 text-xs text-red-600">{errors.full_name.message}</p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {t('field_age')} <span className="text-red-600">*</span>
                </label>
                <input
                  type="number"
                  {...register('age')}
                  placeholder="0–120"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
                {errors.age && <p className="mt-1 text-xs text-red-600">{errors.age.message}</p>}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {t('field_sex')} <span className="text-red-600">*</span>
                </label>
                <select
                  {...register('sex')}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                  <option value="Unknown">Unknown</option>
                </select>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-2">
              <input
                id="anon-check"
                type="checkbox"
                {...register('is_anonymized')}
                className="rounded border-slate-300"
              />
              <label htmlFor="anon-check" className="text-xs text-slate-600">
                Mark identifier as anonymized non-PHI token
              </label>
            </div>
          </div>

          {/* Vitals Section */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="mb-4 border-b border-slate-100 pb-3">
              <h2 className="text-sm font-semibold text-slate-900">{t('reg_sec2')}</h2>
              <p className="text-xs text-slate-500">
                Real-time plausibility & missing-vital safety checks run prior to AI triage
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">{t('field_sbp')}</label>
                <input
                  type="number"
                  {...register('systolic_bp')}
                  placeholder="e.g. 120"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">{t('field_dbp')}</label>
                <input
                  type="number"
                  {...register('diastolic_bp')}
                  placeholder="e.g. 80"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">{t('field_pulse')}</label>
                <input
                  type="number"
                  {...register('pulse_rate')}
                  placeholder="e.g. 78"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">{t('field_temp')}</label>
                  <select
                    {...register('temperature_unit')}
                    className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px]"
                  >
                    <option value="C">°C</option>
                    <option value="F">°F</option>
                  </select>
                </div>
                <input
                  type="number"
                  step="0.1"
                  {...register('temperature')}
                  placeholder={tempUnit === 'C' ? '37.0' : '98.6'}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">{t('field_spo2')}</label>
                <input
                  type="number"
                  step="0.5"
                  {...register('spo2')}
                  placeholder="e.g. 98"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            {/* Live Missing / Invalid Vital Warnings */}
            {vitalValidation && (vitalValidation.has_invalid_vitals || vitalValidation.missing_vitals.length > 0) && (
              <div className="mt-4 space-y-2">
                {vitalValidation.has_invalid_vitals && (
                  <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-800">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <ShieldAlert className="h-4 w-4 text-red-600" />
                      Invalid Vital Value Warning (Triggers Safety Abstention if Saved)
                    </div>
                    <ul className="mt-1 list-disc pl-5">
                      {vitalValidation.warnings
                        .filter((w) => !w.startsWith('Missing vitals'))
                        .map((w, idx) => (
                          <li key={idx}>{w}</li>
                        ))}
                    </ul>
                  </div>
                )}

                {vitalValidation.missing_vitals.length > 0 && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                      Missing Vitals Notice ({vitalValidation.missing_vitals.join(', ')})
                    </div>
                    <p className="mt-0.5">
                      Missing essential vitals will be surfaced in triage and may require nurse review or
                      abstention.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Chief Complaint & History */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-sm font-semibold text-slate-900">
                {t('reg_sec3')}
              </h2>
              <div className="flex items-center gap-1.5 text-xs text-slate-600">
                <Languages className="h-4 w-4 text-blue-600" />
                <select
                  {...register('declared_language')}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs"
                >
                  <option value="auto">Auto-detect Language</option>
                  <option value="en">English (en)</option>
                  <option value="hi">Hindi / Hinglish</option>
                  <option value="ta">Tamil / Tanglish</option>
                  <option value="te">Telugu</option>
                  <option value="bn">Bengali</option>
                  <option value="mr">Marathi</option>
                  <option value="es">Spanish (es)</option>
                </select>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {t('field_complaint')} <span className="text-red-600">*</span>
                </label>
                <textarea
                  rows={3}
                  {...register('chief_complaint')}
                  placeholder="Describe clinical symptoms (4+ characters, e.g. Severe chest pain, High fever with vomiting, Mild cough)..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B5E57] focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Tip: Very brief or unmapped inputs (e.g. &ldquo;as&rdquo;) intentionally trigger safety abstention for nurse review.
                </p>
                {errors.chief_complaint && (
                  <p className="mt-1 text-xs text-red-600">{errors.chief_complaint.message}</p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {t('field_conditions')}
                  </label>
                  <input
                    type="text"
                    {...register('known_conditions_text')}
                    placeholder="e.g. Hypertension, Type 2 Diabetes, Asthma"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {t('field_medications')}
                  </label>
                  <input
                    type="text"
                    {...register('medications_text')}
                    placeholder="e.g. Metformin 500mg, Aspirin 81mg"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => navigate('/records')}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0B5E57] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#094c46] disabled:opacity-50"
            >
              <ClipboardPlus className="h-4 w-4" />
              {isSubmitting
                ? 'Saving Patient Record...'
                : editPatientId
                  ? 'Update Pre-Assessment Record'
                  : t('btn_save_patient')}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
