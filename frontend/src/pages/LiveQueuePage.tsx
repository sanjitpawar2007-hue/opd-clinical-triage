import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Filter,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { dashboardApi, queueApi } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { StatusBadge, TriageLevelBadge } from '../components/ui/Badges';
import type { Department, QueueEntry } from '../types';

function formatWaitDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}h ${String(remMins).padStart(2, '0')}m`;
  }
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export const LiveQueuePage: React.FC = () => {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [entries, setEntries] = useState<QueueEntry[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [wsConnected, setWsConnected] = useState(false);
  const [tickSeconds, setTickSeconds] = useState(0);

  // Filters
  const [search, setSearch] = useState('');
  const [departmentCode, setDepartmentCode] = useState('');
  const [priorityLevel, setPriorityLevel] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [emergencyOnly, setEmergencyOnly] = useState(false);
  const [includeCompleted, setIncludeCompleted] = useState(false);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const loadQueue = useCallback(async () => {
    try {
      const data = await queueApi.list({
        include_completed: includeCompleted,
        department_code: departmentCode || undefined,
        priority_level: priorityLevel ? Number(priorityLevel) : undefined,
        status: statusFilter || undefined,
        emergency_only: emergencyOnly,
        search: search || undefined,
      });
      setEntries(data);
      setTickSeconds(0);
    } finally {
      setLoading(false);
    }
  }, [includeCompleted, departmentCode, priorityLevel, statusFilter, emergencyOnly, search]);

  useEffect(() => {
    dashboardApi.departments().then(setDepartments).catch(() => {});
  }, []);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  // Live 1-second wait duration ticker
  useEffect(() => {
    const timer = window.setInterval(() => setTickSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // WebSocket live push + reconnect
  useEffect(() => {
    if (import.meta.env.VITE_PORTABLE_MODE === 'true') {
      setWsConnected(false);
      return;
    }
    let ws: WebSocket | null = null;
    let closed = false;
    let reconnectTimer: number | undefined;

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws/queue`;
      ws = new WebSocket(url);
      ws.onopen = () => setWsConnected(true);
      ws.onmessage = () => {
        loadQueue();
      };
      ws.onclose = () => {
        setWsConnected(false);
        if (!closed) {
          reconnectTimer = window.setTimeout(connect, 4000);
        }
      };
      ws.onerror = () => {
        setWsConnected(false);
      };
    };

    connect();
    return () => {
      closed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (ws) ws.close();
    };
  }, [loadQueue]);

  const handleStatusChange = async (
    entryId: number,
    nextStatus: 'WAITING' | 'UNDER_ASSESSMENT' | 'IN_CONSULTATION' | 'COMPLETED'
  ) => {
    setUpdatingId(entryId);
    try {
      await queueApi.updateStatus(entryId, nextStatus);
      await loadQueue();
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">{t('queue_title')}</h1>
          <p className="text-sm text-slate-500">
            {t('queue_subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
              wsConnected
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            {import.meta.env.VITE_PORTABLE_MODE === 'true'
              ? 'Portable Local Sync'
              : wsConnected
                ? 'WebSocket Live'
                : 'Reconnecting'}
          </div>
          <button
            type="button"
            onClick={loadQueue}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t('queue_sync')}
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-xs text-blue-950">
        <ShieldAlert className="h-4 w-4 shrink-0 text-blue-700" />
        <span>
          <strong>Clinical Safeguard:</strong> Queue order reflects automated priority + FIFO arrival order
          and assists operational flow only — it never replaces bedside clinical judgment.
        </span>
      </div>

      {/* Filters Toolbar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-6">
        <div className="relative md:col-span-2">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Patient ID, name, complaint..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-xs focus:border-blue-600 focus:outline-none"
          />
        </div>

        <select
          value={departmentCode}
          onChange={(e) => setDepartmentCode(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
        >
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d.code} value={d.code}>
              {d.name}
            </option>
          ))}
        </select>

        <select
          value={priorityLevel}
          onChange={(e) => setPriorityLevel(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
        >
          <option value="">All Priorities (1–5)</option>
          {[1, 2, 3, 4, 5].map((lvl) => (
            <option key={lvl} value={String(lvl)}>
              Priority Level {lvl}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
        >
          <option value="">Active Statuses</option>
          <option value="WAITING">Waiting</option>
          <option value="UNDER_ASSESSMENT">Under Assessment</option>
          <option value="IN_CONSULTATION">In Consultation</option>
          <option value="COMPLETED">Completed</option>
        </select>

        <div className="flex items-center justify-between gap-3 text-xs text-slate-700">
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={emergencyOnly}
              onChange={(e) => setEmergencyOnly(e.target.checked)}
              className="rounded border-slate-300 text-red-600"
            />
            <span className="font-medium text-red-700">Emergency</span>
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={includeCompleted}
              onChange={(e) => setIncludeCompleted(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Completed</span>
          </label>
        </div>
      </div>

      {/* Queue Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">#</th>
                <th className="px-4 py-3 font-semibold">Patient ID / Name</th>
                <th className="px-4 py-3 font-semibold">Registered</th>
                <th className="px-4 py-3 font-semibold">Priority & Flags</th>
                <th className="px-4 py-3 font-semibold">Department</th>
                <th className="px-4 py-3 font-semibold">Waiting Duration</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Workflow Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.map((entry, idx) => {
                const liveWait =
                  entry.status === 'COMPLETED' || entry.status === 'IN_CONSULTATION'
                    ? entry.waiting_seconds
                    : entry.waiting_seconds + tickSeconds;

                return (
                  <tr
                    key={entry.id}
                    className={`transition ${
                      entry.is_emergency || entry.abstained
                        ? 'bg-red-50/40 hover:bg-red-50/70'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="px-4 py-3 font-mono font-semibold text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => navigate(`/triage/${entry.patient_id}`)}
                        className="text-left hover:underline"
                      >
                        <div className="font-mono font-semibold text-slate-900">{entry.patient_uid}</div>
                        <div className="text-slate-600">
                          {entry.patient_name} · {entry.age}y {entry.sex}
                        </div>
                      </button>
                      <div className="mt-0.5 max-w-xs truncate text-[11px] text-slate-500">
                        {entry.chief_complaint}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600 tabular-nums">
                      {new Date(entry.queued_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <TriageLevelBadge
                          level={entry.abstained ? null : entry.priority_level}
                          abstained={entry.abstained}
                        />
                        {entry.is_overridden && (
                          <span className="inline-flex items-center gap-1 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-800">
                            <AlertTriangle className="h-3 w-3" /> RULE OVERRIDE
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-800">
                        {entry.department_name || 'Pending Assignment'}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {formatWaitDuration(liveWait)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={entry.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {entry.status === 'WAITING' && (
                          <button
                            type="button"
                            disabled={updatingId === entry.id}
                            onClick={() => handleStatusChange(entry.id, 'UNDER_ASSESSMENT')}
                            className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                          >
                            Start Review
                          </button>
                        )}
                        {(entry.status === 'WAITING' || entry.status === 'UNDER_ASSESSMENT') && (
                          <button
                            type="button"
                            disabled={updatingId === entry.id}
                            onClick={() => handleStatusChange(entry.id, 'IN_CONSULTATION')}
                            className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                          >
                            Call Next <ArrowRight className="h-3 w-3" />
                          </button>
                        )}
                        {entry.status === 'IN_CONSULTATION' && (
                          <button
                            type="button"
                            disabled={updatingId === entry.id}
                            onClick={() => handleStatusChange(entry.id, 'COMPLETED')}
                            className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            Complete Visit
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {!loading && entries.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    <Filter className="mx-auto mb-2 h-5 w-5 text-slate-300" />
                    No patients match the current queue filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
