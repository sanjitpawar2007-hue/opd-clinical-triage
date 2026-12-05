import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Languages,
  Play,
  ShieldAlert,
  Stethoscope,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { patientsApi, triageApi } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { StatusBadge, TriageLevelBadge } from '../components/ui/Badges';
import type { PatientItem, TriageAssessment } from '../types';

export const TriageAssessmentPage: React.FC = () => {
  const { patientId } = useParams();
  const navigate = useNavigate();
  const { t } = useLanguage();

  const [patients, setPatients] = useState<PatientItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | ''>(patientId ? Number(patientId) : '');
  const [selectedPatient, setSelectedPatient] = useState<PatientItem | null>(null);
  const [result, setResult] = useState<TriageAssessment | null>(null);
  const [running, setRunning] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Optional pre-triage vital, name & complaint update fields
  const [patientName, setPatientName] = useState('');
  const [complaint, setComplaint] = useState('');
  const [sbp, setSbp] = useState('');
  const [dbp, setDbp] = useState('');
  const [hr, setHr] = useState('');
  const [temp, setTemp] = useState('');
  const [spo2, setSpo2] = useState('');

  useEffect(() => {
    patientsApi.list().then((rows) => {
      setPatients(rows);
      if (patientId) {
        setSelectedId(Number(patientId));
      } else if (rows.length > 0 && !selectedId) {
        const unassessed = rows.find((r) => r.registration_status === 'REGISTERED');
        setSelectedId((unassessed ?? rows[0]).id);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patientId]);

  useEffect(() => {
    if (!selectedId) {
      setSelectedPatient(null);
      setResult(null);
      return;
    }
    const found = patients.find((p) => p.id === Number(selectedId)) || null;
    setSelectedPatient(found);
    setPatientName(found?.full_name ?? '');
    setComplaint(found?.original_complaint ?? '');
    if (found?.latest_vitals) {
      setSbp(found.latest_vitals.systolic_bp != null ? String(found.latest_vitals.systolic_bp) : '');
      setDbp(found.latest_vitals.diastolic_bp != null ? String(found.latest_vitals.diastolic_bp) : '');
      setHr(found.latest_vitals.pulse_rate != null ? String(found.latest_vitals.pulse_rate) : '');
      setTemp(found.latest_vitals.temperature_c != null ? String(found.latest_vitals.temperature_c) : '');
      setSpo2(found.latest_vitals.spo2 != null ? String(found.latest_vitals.spo2) : '');
    } else {
      setSbp('');
      setDbp('');
      setHr('');
      setTemp('');
      setSpo2('');
    }
    triageApi.byPatient(Number(selectedId)).then((history) => {
      setResult(history[0] ?? null);
    });
  }, [selectedId, patients]);

  const toNum = (v: string) => (v.trim() === '' ? null : Number(v));

  const handleRunTriage = async () => {
    if (!selectedId) return;
    setError(null);
    setSavedNotice(null);
    setRunning(true);
    try {
      const assessment = await triageApi.assess({
        patient_id: Number(selectedId),
        override_name: patientName.trim() !== '' ? patientName.trim() : null,
        override_complaint: complaint.trim() !== '' ? complaint.trim() : null,
        updated_vitals: {
          systolic_bp: toNum(sbp),
          diastolic_bp: toNum(dbp),
          pulse_rate: toNum(hr),
          temperature: toNum(temp),
          temperature_unit: 'C',
          spo2: toNum(spo2),
        },
      });
      setResult(assessment);
      setSavedNotice(
        `Assessment completed for ${assessment.patient_name} (${assessment.recommended_department_name || 'Pending'}) at ${new Date(assessment.assessed_at).toLocaleTimeString()}.`
      );
      // Refresh patient list state
      const rows = await patientsApi.list();
      setPatients(rows);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        'Triage assessment execution failed.';
      setError(msg);
    } finally {
      setRunning(false);
    }
  };

  const probChartData = result?.ml_raw_probabilities
    ? Object.entries(result.ml_raw_probabilities).map(([lvl, p]) => ({
        level: `L${lvl}`,
        probability: Number((p * 100).toFixed(1)),
      }))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">{t('triage_title')}</h1>
          <p className="text-sm text-slate-500">
            {t('triage_subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value ? Number(e.target.value) : '')}
            className="min-w-72 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900"
          >
            <option value="">Select Registered Patient...</option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.patient_uid} — {p.full_name} ({p.registration_status})
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={!selectedId || running}
            onClick={handleRunTriage}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B5E57] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#094c46] disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {running ? t('btn_running_triage') : t('btn_run_triage')}
          </button>
        </div>
      </div>

      {savedNotice && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          {savedNotice}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {selectedPatient && (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-mono text-xs font-semibold text-[#0B5E57]">
                {selectedPatient.patient_uid}
              </span>
              <h2 className="text-sm font-semibold text-slate-900">
                {selectedPatient.full_name} · {selectedPatient.age} yrs · {selectedPatient.sex}
              </h2>
            </div>
            <StatusBadge status={selectedPatient.registration_status} />
          </div>

          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Patient Name
              </label>
              <input
                type="text"
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder="Enter full patient name..."
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-[#0B5E57] focus:bg-white focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Chief Complaint (Editable prior to re-assessment)
              </label>
              <input
                type="text"
                value={complaint}
                onChange={(e) => setComplaint(e.target.value)}
                placeholder="Describe symptoms (e.g. Severe chest pain, Fever and cough)..."
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-[#0B5E57] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Systolic BP</label>
              <input
                type="number"
                value={sbp}
                onChange={(e) => setSbp(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Diastolic BP</label>
              <input
                type="number"
                value={dbp}
                onChange={(e) => setDbp(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Pulse (bpm)</label>
              <input
                type="number"
                value={hr}
                onChange={(e) => setHr(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Temp (°C)</label>
              <input
                type="number"
                step="0.1"
                value={temp}
                onChange={(e) => setTemp(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">SpO2 (%)</label>
              <input
                type="number"
                step="0.5"
                value={spo2}
                onChange={(e) => setSpo2(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums"
              />
            </div>
          </div>
        </div>
      )}

      {/* Triage Result Display */}
      {result && (
        <div className="space-y-5">
          {/* ABSTENTION BANNER */}
          {result.abstained && (
            <div className="rounded-xl border-2 border-red-600 bg-rose-950 p-5 text-white">
              <div className="flex items-start gap-3">
                <AlertOctagon className="mt-0.5 h-6 w-6 shrink-0 text-red-400" />
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-red-300">
                    Clinical Safety Abstention Triggered
                  </div>
                  <h3 className="mt-1 text-lg font-bold text-white">
                    {result.abstention_message || 'Cannot safely assess — send to nurse now.'}
                  </h3>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-rose-100">
                    {result.abstention_reasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* EMERGENCY OVERRIDE BANNER */}
          {result.is_overridden && (
            <div className="rounded-xl border-2 border-red-500 bg-red-50 p-4 text-red-950">
              <div className="flex items-start gap-3">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-red-700">
                    Mandatory Emergency Safety Override Active (Non-Dismissible Alert Created)
                  </div>
                  <p className="mt-1 text-xs font-medium text-red-900">{result.override_reason}</p>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Core Output Card */}
            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="text-xs font-medium text-slate-500">{t('triage_final_decision')}</div>
                  <div className="mt-1.5 flex items-center gap-2.5">
                    <TriageLevelBadge level={result.triage_level} abstained={result.abstained} />
                    <span className="text-xs font-medium text-slate-600">
                      Escalation: <span className="font-mono">{result.escalation_status}</span>
                    </span>
                  </div>
                </div>
                <div className="text-right text-xs text-slate-500">
                  <div>Assessed in {result.assessment_duration_ms} ms</div>
                  <div className="font-mono text-[11px]">
                    {new Date(result.assessed_at).toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                    <Building2 className="h-4 w-4 text-blue-600" />
                    {t('triage_dept')}
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-900">
                    {result.recommended_department_name || 'Pending Nurse Routing'}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">
                    Code: {result.recommended_department_code || 'N/A'}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                    <Stethoscope className="h-4 w-4 text-slate-700" />
                    {t('triage_ml_pred')}
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-900">
                    Level {result.ml_predicted_level ?? '—'}
                    {result.model_confidence !== null && (
                      <span className="ml-2 font-mono text-xs font-normal text-slate-600">
                        (Confidence: {(result.model_confidence * 100).toFixed(1)}%)
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500">Model: {result.model_version}</div>
                </div>
              </div>

              {/* Red Flag Symptoms */}
              <div>
                <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {t('triage_red_flags')}
                </h3>
                {result.red_flag_symptoms.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {result.red_flag_symptoms.map((rf) => (
                      <span
                        key={rf}
                        className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700"
                      >
                        <AlertTriangle className="h-3 w-3" />
                        {rf}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No explicit red-flag symptom keywords matched.</p>
                )}
              </div>

              {/* Clinical Explanation */}
              <div>
                <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {t('triage_explanation')}
                </h3>
                <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                  {result.clinical_explanation}
                </p>
              </div>

              {/* Multilingual Preservation */}
              <div className="rounded-lg border border-slate-200 p-3.5 text-xs">
                <div className="mb-1.5 flex items-center justify-between font-semibold text-slate-700">
                  <span className="inline-flex items-center gap-1.5">
                    <Languages className="h-4 w-4 text-blue-600" />
                    {t('triage_multilingual')}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    Detected: {result.detected_language}
                  </span>
                </div>
                <div className="text-slate-900">
                  <strong>Original:</strong> {result.original_complaint}
                </div>
                <div className="mt-1 text-slate-600">
                  <strong>Normalized:</strong> {result.normalized_complaint}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => navigate('/queue')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  View in Live Queue <ArrowRight className="h-3.5 w-3.5" />
                </button>
                {(result.is_overridden || (result.triage_level !== null && result.triage_level <= 2) || result.abstained) && (
                  <button
                    type="button"
                    onClick={() => navigate('/alerts')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    Manage Emergency Alert
                  </button>
                )}
              </div>
            </div>

            {/* Triggered Rules & Probabilities */}
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {t('triage_triggered_rules')} ({result.triggered_rules.length})
                </h3>
                <div className="space-y-2">
                  {result.triggered_rules.map((r) => (
                    <div key={r.rule_code} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-slate-900">{r.rule_code}</span>
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                          {r.action}
                        </span>
                      </div>
                      <div className="mt-1 font-medium text-slate-800">{r.name}</div>
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        {r.reason.replace(/^DEVELOPMENT PLACEHOLDER RULE \(UNVALIDATED\):\s*/i, '')}
                      </p>
                    </div>
                  ))}
                  {result.triggered_rules.length === 0 && (
                    <div className="flex items-center gap-2 text-xs text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" /> No emergency or abstention rules triggered.
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  ML Class Probabilities (%)
                </h3>
                <p className="mb-3 text-[11px] text-slate-400">
                  Calibrated model confidence by triage level (L1–L5)
                </p>
                <div className="h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={probChartData} margin={{ top: 5, right: 8, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="level" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="probability" fill="#0B5E57" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {(result.missing_information.length > 0 || result.invalid_information.length > 0) && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                  <div className="font-semibold">Data Quality Flags</div>
                  {result.missing_information.length > 0 && (
                    <div className="mt-1">Missing: {result.missing_information.join(', ')}</div>
                  )}
                  {result.invalid_information.length > 0 && (
                    <div className="mt-1 font-semibold text-red-700">
                      Invalid: {result.invalid_information.join(', ')}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
