import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Edit3,
  FileCheck2,
  Languages,
  Search,
  Stethoscope,
} from 'lucide-react';
import { patientsApi, triageApi } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { StatusBadge, TriageLevelBadge } from '../components/ui/Badges';
import type { PatientItem, TriageAssessment } from '../types';

export const PatientRecordsPage: React.FC = () => {
  const { patientId } = useParams();
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [patients, setPatients] = useState<PatientItem[]>([]);
  const [selected, setSelected] = useState<PatientItem | null>(null);
  const [assessments, setAssessments] = useState<TriageAssessment[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const loadPatients = async () => {
    setLoading(true);
    try {
      const rows = await patientsApi.list({
        search: search || undefined,
        status: statusFilter || undefined,
      });
      setPatients(rows);
      if (patientId) {
        const match = rows.find((r) => r.id === Number(patientId));
        if (match) setSelected(match);
      } else if (!selected && rows.length > 0) {
        setSelected(rows[0]);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPatients();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, statusFilter]);

  useEffect(() => {
    if (!selected) {
      setAssessments([]);
      return;
    }
    triageApi.byPatient(selected.id).then(setAssessments).catch(() => setAssessments([]));
  }, [selected]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">{t('records_title')}</h1>
        <p className="text-sm text-slate-500">
          {t('records_subtitle')}
        </p>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative min-w-64 flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Patient ID, name, or complaint..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-xs focus:border-blue-600 focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700"
        >
          <option value="">All Registration Statuses</option>
          <option value="REGISTERED">Registered (Pre-Assessment)</option>
          <option value="ASSESSED">Assessed</option>
          <option value="ABSTAINED_NEEDS_NURSE">Abstained — Needs Nurse</option>
          <option value="UNDER_ASSESSMENT">Under Assessment</option>
          <option value="IN_CONSULTATION">In Consultation</option>
          <option value="COMPLETED">Completed</option>
        </select>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Patient List */}
        <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white xl:col-span-7">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="whitespace-nowrap px-3 py-3 font-semibold">Patient ID</th>
                  <th className="px-3 py-3 font-semibold">Patient</th>
                  <th className="whitespace-nowrap px-3 py-3 font-semibold">Triage</th>
                  <th className="whitespace-nowrap px-3 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {patients.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => setSelected(p)}
                    className={`cursor-pointer transition ${
                      selected?.id === p.id ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="whitespace-nowrap px-3 py-3 font-mono font-semibold text-slate-900">
                      {p.patient_uid}
                    </td>
                    <td className="min-w-0 px-3 py-3">
                      <div className="truncate font-medium text-slate-900">{p.full_name}</div>
                      <div className="max-w-[150px] truncate text-[11px] text-slate-500 2xl:max-w-[220px]">
                        {p.chief_complaint}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <TriageLevelBadge level={p.latest_triage_level} abstained={p.latest_abstained} />
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <StatusBadge status={p.registration_status} />
                    </td>
                  </tr>
                ))}
                {!loading && patients.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                      No patient records found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Selected Patient Inspector */}
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 xl:col-span-5">
          {!selected ? (
            <div className="flex h-64 items-center justify-center text-xs text-slate-400">
              Select a patient record to inspect clinical details.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div className="min-w-0">
                  <div className="font-mono text-xs font-semibold text-[#0B5E57]">{selected.patient_uid}</div>
                  <h2 className="mt-0.5 text-base font-semibold text-slate-900">{selected.full_name}</h2>
                  <p className="text-xs text-slate-500">
                    {selected.age} yrs · {selected.sex} · Registered{' '}
                    {new Date(selected.created_at).toLocaleString()}
                  </p>
                </div>
                <StatusBadge status={selected.registration_status} />
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/triage/${selected.id}`)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Stethoscope className="h-3.5 w-3.5" />
                  {assessments.length > 0 ? 'Re-Run AI Triage' : 'Run AI Triage Assessment'}
                </button>
                {selected.can_edit_before_assessment && (
                  <button
                    type="button"
                    onClick={() => navigate(`/register?edit=${selected.id}`)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit Pre-Assessment Details
                  </button>
                )}
              </div>

              {/* Multilingual Preserved Complaint */}
              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
                <div className="flex items-center justify-between font-semibold text-slate-700">
                  <span className="inline-flex items-center gap-1.5">
                    <Languages className="h-3.5 w-3.5 text-blue-600" />
                    Chief Complaint (Original Preserved)
                  </span>
                  <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] text-slate-600 ring-1 ring-slate-200">
                    lang: {selected.detected_language}
                  </span>
                </div>
                <p className="font-medium text-slate-900">{selected.original_complaint}</p>
                {selected.normalized_complaint !== selected.original_complaint && (
                  <div className="border-t border-slate-200 pt-2 text-[11px] text-slate-600">
                    <strong>Normalized Reference:</strong> {selected.normalized_complaint}
                  </div>
                )}
              </div>

              {/* Vitals Summary */}
              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Latest Recorded Vitals
                </h3>
                {selected.latest_vitals ? (
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-lg border border-slate-200 p-2.5">
                      <div className="text-[11px] text-slate-500">BP (mmHg)</div>
                      <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                        {selected.latest_vitals.systolic_bp ?? '—'}/
                        {selected.latest_vitals.diastolic_bp ?? '—'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-2.5">
                      <div className="text-[11px] text-slate-500">Pulse (bpm)</div>
                      <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                        {selected.latest_vitals.pulse_rate ?? '—'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-2.5">
                      <div className="text-[11px] text-slate-500">SpO2 (%)</div>
                      <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                        {selected.latest_vitals.spo2 ?? '—'}%
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-2.5">
                      <div className="text-[11px] text-slate-500">Temp (°C)</div>
                      <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                        {selected.latest_vitals.temperature_c ?? '—'}
                      </div>
                    </div>
                    <div className="col-span-2 rounded-lg border border-slate-200 p-2.5">
                      <div className="text-[11px] text-slate-500">Conditions / Meds</div>
                      <div className="mt-0.5 truncate text-slate-800">
                        {selected.known_conditions.length > 0
                          ? selected.known_conditions.join(', ')
                          : 'None reported'}
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">No vital signs recorded.</p>
                )}

                {selected.vital_validation && selected.vital_validation.warnings.length > 0 && (
                  <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                    <div className="flex items-center gap-1 font-semibold">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                      Vital Validation Warnings
                    </div>
                    <ul className="mt-1 list-disc pl-4">
                      {selected.vital_validation.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Assessment History */}
              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <FileCheck2 className="h-3.5 w-3.5" />
                  Triage Assessment History ({assessments.length})
                </h3>
                <div className="space-y-2.5">
                  {assessments.map((a) => (
                    <div key={a.id} className="rounded-lg border border-slate-200 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <TriageLevelBadge level={a.triage_level} abstained={a.abstained} />
                        <span className="font-mono text-[11px] text-slate-400">
                          {new Date(a.assessed_at).toLocaleTimeString()}
                        </span>
                      </div>
                      <div className="mt-1.5 font-medium text-slate-800">
                        Dept: {a.recommended_department_name || 'Pending'} · Escalation: {a.escalation_status}
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600">{a.clinical_explanation}</p>
                    </div>
                  ))}
                  {assessments.length === 0 && (
                    <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                      No triage assessments completed yet.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
