import React, { useEffect, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { auditApi } from '../api/client';
import type { AuditLog } from '../types';

export const AuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [actionFilter, setActionFilter] = useState('');
  const [resourceFilter, setResourceFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const data = await auditApi.list({
        action: actionFilter || undefined,
        resource_type: resourceFilter || undefined,
        limit: 150,
      });
      setLogs(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actionFilter, resourceFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Clinical & Security Audit Trail</h1>
          <p className="text-sm text-slate-500">
            Immutable audit event log covering triage runs, rule overrides, alert actions, and RBAC
          </p>
        </div>
        <button
          type="button"
          onClick={loadLogs}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Logs
        </button>
      </div>

      <div className="flex flex-wrap gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative min-w-60 flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            placeholder="Filter by action (e.g. EMERGENCY, TRIAGE, LOGIN)..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-xs"
          />
        </div>
        <select
          value={resourceFilter}
          onChange={(e) => setResourceFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700"
        >
          <option value="">All Resource Types</option>
          <option value="patient">Patient</option>
          <option value="triage_assessment">Triage Assessment</option>
          <option value="emergency_alert">Emergency Alert</option>
          <option value="queue_entry">Queue Entry</option>
          <option value="clinical_rule">Clinical Rule</option>
          <option value="user">Auth / User</option>
          <option value="system_setting">System Setting</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Timestamp (UTC/Local)</th>
                <th className="px-4 py-3 font-semibold">Actor</th>
                <th className="px-4 py-3 font-semibold">Action</th>
                <th className="px-4 py-3 font-semibold">Resource</th>
                <th className="px-4 py-3 font-semibold">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-slate-500 tabular-nums">
                    {new Date(log.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className="font-semibold text-slate-900">@{log.actor_username}</span>
                    <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] uppercase text-slate-600">
                      {log.actor_role}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] font-semibold text-blue-900">
                    {log.action}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-slate-700">
                    {log.resource_type}#{log.resource_id}
                  </td>
                  <td className="max-w-md px-4 py-2.5">
                    <code className="block truncate rounded bg-slate-50 px-2 py-1 text-[10px] text-slate-600">
                      {JSON.stringify(log.details_json)}
                    </code>
                  </td>
                </tr>
              ))}
              {!loading && logs.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    No audit log entries match the current filters.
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
