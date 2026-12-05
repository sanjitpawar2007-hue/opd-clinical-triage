import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertOctagon, CheckCircle2, ShieldAlert } from 'lucide-react';
import { alertsApi } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { StatusBadge } from '../components/ui/Badges';
import type { EmergencyAlert } from '../types';

const CLINICAL_ACTIONS = [
  'Dispatched to Resuscitation Bay',
  'Bedside Nurse Assessment Completed',
  'Escalated to On-Call Physician',
  'Transferred to Emergency Department',
  'Immediate Vital Re-check & Stabilization',
] as const;

export const EmergencyAlertsPage: React.FC = () => {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [alerts, setAlerts] = useState<EmergencyAlert[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [resolvingAlert, setResolvingAlert] = useState<EmergencyAlert | null>(null);
  const [clinicalAction, setClinicalAction] = useState<(typeof CLINICAL_ACTIONS)[number]>(
    'Dispatched to Resuscitation Bay'
  );
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadAlerts = async () => {
    const data = await alertsApi.list(statusFilter || undefined);
    setAlerts(data);
  };

  useEffect(() => {
    loadAlerts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const handleAcknowledge = async (id: number) => {
    await alertsApi.acknowledge(id);
    await loadAlerts();
  };

  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingAlert) return;
    setError(null);
    if (resolutionNotes.trim().length < 5) {
      setError('Resolution clinical notes must be at least 5 characters.');
      return;
    }
    try {
      await alertsApi.resolve(resolvingAlert.id, {
        clinical_action_taken: clinicalAction,
        resolution_notes: resolutionNotes.trim(),
      });
      setResolvingAlert(null);
      setResolutionNotes('');
      await loadAlerts();
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
          'Failed to resolve emergency alert.'
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">{t('alerts_title')}</h1>
          <p className="text-sm text-slate-500">
            {t('alerts_subtitle')}
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
        >
          <option value="">All Alerts</option>
          <option value="ACTIVE">Active</option>
          <option value="ACKNOWLEDGED">Acknowledged</option>
          <option value="RESOLVED">Resolved</option>
        </select>
      </div>

      <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-900">
        <ShieldAlert className="h-4 w-4 shrink-0 text-red-600" />
        <span>
          <strong>Non-Dismissible Safety Policy:</strong> Emergency overrides cannot be dismissed or cleared
          without an authorized clinician documenting the clinical intervention performed.
        </span>
      </div>

      <div className="space-y-3">
        {alerts.map((alert) => (
          <div
            key={alert.id}
            className={`rounded-xl border p-5 transition ${
              alert.status === 'ACTIVE'
                ? 'border-red-300 bg-red-50/40'
                : alert.status === 'ACKNOWLEDGED'
                  ? 'border-amber-200 bg-amber-50/30'
                  : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <AlertOctagon
                    className={`h-4 w-4 ${alert.status === 'RESOLVED' ? 'text-slate-400' : 'text-red-600'}`}
                  />
                  <span className="font-mono text-xs font-bold text-slate-900">{alert.patient_uid}</span>
                  <span className="text-xs font-medium text-slate-600">({alert.patient_name})</span>
                  <StatusBadge status={alert.status} />
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                    {alert.severity}
                  </span>
                </div>
                <h2 className="text-sm font-semibold text-slate-900">{alert.title}</h2>
                <p className="text-xs leading-relaxed text-slate-700">{alert.message}</p>

                {alert.triggered_rules.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {alert.triggered_rules.map((code) => (
                      <span
                        key={code}
                        className="rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-700"
                      >
                        {code}
                      </span>
                    ))}
                  </div>
                )}

                {alert.status === 'RESOLVED' && (
                  <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-900">
                    <CheckCircle2 className="mr-1 inline h-3.5 w-3.5 text-emerald-700" />
                    <strong>Clinical Action:</strong> {alert.clinical_action_taken} — {alert.resolution_notes}{' '}
                    <span className="text-[11px] text-emerald-700">
                      (by {alert.resolved_by_name} at{' '}
                      {alert.resolved_at ? new Date(alert.resolved_at).toLocaleString() : ''})
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/triage/${alert.patient_id}`)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Inspect Patient
                </button>
                {alert.status === 'ACTIVE' && (
                  <button
                    type="button"
                    onClick={() => handleAcknowledge(alert.id)}
                    className="rounded-lg border border-amber-300 bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-200"
                  >
                    Acknowledge
                  </button>
                )}
                {alert.status !== 'RESOLVED' && (
                  <button
                    type="button"
                    onClick={() => {
                      setResolvingAlert(alert);
                      setError(null);
                    }}
                    className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    Record Clinical Action & Resolve
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}

        {alerts.length === 0 && (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-400">
            No emergency alerts match the selected filter.
          </div>
        )}
      </div>

      {/* Clinical Action Modal */}
      {resolvingAlert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">
              Authorized Clinical Action Required — {resolvingAlert.patient_uid}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Documenting intervention records a permanent attribution entry in clinical audit logs.
            </p>

            {error && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleResolveSubmit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Clinical Intervention Performed
                </label>
                <select
                  value={clinicalAction}
                  onChange={(e) => setClinicalAction(e.target.value as (typeof CLINICAL_ACTIONS)[number])}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                >
                  {CLINICAL_ACTIONS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Clinical Resolution Notes (required)
                </label>
                <textarea
                  rows={3}
                  required
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="Describe bedside assessment, vitals re-check, or physician handoff..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResolvingAlert(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Confirm & Resolve Alert
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
