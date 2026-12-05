import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldAlert,
  Stethoscope,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { alertsApi, dashboardApi } from '../api/client';
import { StatusBadge, TriageLevelBadge } from '../components/ui/Badges';
import { useLanguage } from '../context/LanguageContext';
import type { DashboardSummary, EmergencyAlert } from '../types';

const LEVEL_COLORS: Record<number, string> = {
  1: '#dc2626',
  2: '#ea580c',
  3: '#d97706',
  4: '#16a34a',
  5: '#64748b',
};

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [alerts, setAlerts] = useState<EmergencyAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      setError(null);
      const [sumData, alertData] = await Promise.all([dashboardApi.summary(), alertsApi.list()]);
      setSummary(sumData);
      setAlerts(alertData.filter((a) => a.status !== 'RESOLVED'));
    } catch {
      setError('Failed to load live hospital command-center metrics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const id = window.setInterval(fetchData, 15000);
    return () => window.clearInterval(id);
  }, []);

  if (loading && !summary) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-slate-500">
        Loading live hospital telemetry...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">{t('dash_title')}</h1>
          <p className="text-sm text-slate-500">{t('dash_subtitle')}</p>
        </div>
        <button
          type="button"
          onClick={fetchData}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {t('dash_refresh')}
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>
      )}

      {/* KPI Metrics Grid */}
      {summary && (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>{t('kpi_today')}</span>
              <Users className="h-4 w-4 text-slate-400" />
            </div>
            <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
              {summary.total_patients_today}
            </div>
            <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
              {summary.total_patients_all_time} total records
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>{t('kpi_waiting')}</span>
              <Clock className="h-4 w-4 text-amber-500" />
            </div>
            <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
              {summary.patients_waiting}
            </div>
            <div className="mt-1 text-[11px] text-slate-400">Active queue entries</div>
          </div>

          <div className="rounded-xl border border-red-200 bg-red-50/50 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-red-700">
              <span>{t('kpi_emergency')}</span>
              <AlertOctagon className="h-4 w-4 text-red-600" />
            </div>
            <div className="mt-2 text-2xl font-semibold text-red-700 tabular-nums">
              {summary.emergency_patients}
            </div>
            <div className="mt-1 text-[11px] text-red-600 tabular-nums">
              {summary.active_emergency_alerts_count} open alerts
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>{t('kpi_assessment')}</span>
              <Stethoscope className="h-4 w-4 text-blue-600" />
            </div>
            <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
              {summary.patients_under_assessment}
            </div>
            <div className="mt-1 text-[11px] text-slate-400">Awaiting / in triage</div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>{t('kpi_completed')}</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
              {summary.completed_assessments}
            </div>
            <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
              {summary.abstained_count} abstained to nurse
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>{t('kpi_avg_time')}</span>
              <Activity className="h-4 w-4 text-slate-400" />
            </div>
            <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
              {summary.average_triage_time_seconds !== null ? `${summary.average_triage_time_seconds}s` : '—'}
            </div>
            <div className="mt-1 text-[11px] text-slate-400">Engine processing time</div>
          </div>
        </div>
      )}

      {/* Charts Row */}
      {summary && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">{t('chart_dept')}</h2>
                <p className="text-xs text-slate-500">Recommended OPD routing from persisted assessments</p>
              </div>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={summary.department_distribution}
                  margin={{ top: 8, right: 16, left: -12, bottom: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="department_code"
                    tick={{ fontSize: 11, fill: '#475569' }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#475569' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name="Patients" fill="#0B5E57" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-4">
              <h2 className="text-sm font-semibold text-slate-900">{t('chart_triage')}</h2>
              <p className="text-xs text-slate-500">Acuity breakdown across completed triage assessments</p>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={summary.triage_level_distribution.map((item) => ({
                    ...item,
                    shortLabel: `Level ${item.triage_level}`,
                  }))}
                  margin={{ top: 8, right: 16, left: -12, bottom: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="shortLabel"
                    tick={{ fontSize: 11, fill: '#475569' }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#475569' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name="Assessments" radius={[4, 4, 0, 0]}>
                    {summary.triage_level_distribution.map((entry) => (
                      <Cell key={entry.triage_level} fill={LEVEL_COLORS[entry.triage_level] || '#1e3a8a'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Recent Registrations & Live Emergency Alerts */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white xl:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">{t('recent_regs')}</h2>
              <p className="text-xs text-slate-500">Click any patient to run or review triage assessment</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/records')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B5E57] hover:underline"
            >
              {t('all_records')} <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="whitespace-nowrap px-4 py-2.5 font-semibold">Patient ID</th>
                  <th className="whitespace-nowrap px-4 py-2.5 font-semibold">Name / ID</th>
                  <th className="px-4 py-2.5 font-semibold">Complaint</th>
                  <th className="whitespace-nowrap px-4 py-2.5 font-semibold">Triage</th>
                  <th className="whitespace-nowrap px-4 py-2.5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary?.recent_registrations.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => navigate(`/triage/${row.id}`)}
                    className="cursor-pointer transition hover:bg-slate-50"
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-medium text-slate-900">
                      {row.patient_uid}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                      <div className="font-medium text-slate-900">{row.full_name}</div>
                      <div className="text-[11px] text-slate-500">
                        {row.age}y · {row.sex}
                      </div>
                    </td>
                    <td className="max-w-[180px] truncate px-4 py-3 text-slate-600">{row.chief_complaint}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <TriageLevelBadge level={row.triage_level} abstained={row.abstained} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <StatusBadge status={row.registration_status} />
                    </td>
                  </tr>
                ))}
                {summary && summary.recent_registrations.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      No patient registrations recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-red-600" />
              <h2 className="text-sm font-semibold text-slate-900">{t('live_alerts')}</h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/alerts')}
              className="text-xs font-semibold text-red-700 hover:text-red-800"
            >
              {t('manage_all')}
            </button>
          </div>
          <div className="divide-y divide-slate-100 p-2">
            {alerts.slice(0, 5).map((alert) => (
              <div
                key={alert.id}
                onClick={() => navigate('/alerts')}
                className="cursor-pointer rounded-lg p-3 transition hover:bg-red-50/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-red-700">{alert.patient_uid}</span>
                  <StatusBadge status={alert.status} />
                </div>
                <div className="mt-1 text-xs font-semibold text-slate-900">{alert.title}</div>
                <p className="mt-1 line-clamp-2 text-xs text-slate-600">{alert.message}</p>
              </div>
            ))}
            {alerts.length === 0 && (
              <div className="p-6 text-center text-xs text-slate-400">
                No unresolved emergency alerts.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
