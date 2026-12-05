import React, { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, Database, Lock, Save, UserPlus } from 'lucide-react';
import { authApi, settingsApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { User } from '../types';

export const SettingsPage: React.FC = () => {
  const { isAdmin } = useAuth();
  const [status, setStatus] = useState<{
    environment: string;
    demo_mode: boolean;
    using_default_jwt_secret: boolean;
    database: { connected: boolean; dialect: string; server_version: string; managed_pgserver: boolean };
    ml_model: Record<string, unknown>;
  } | null>(null);
  const [threshold, setThreshold] = useState('0.45');
  const [simRooms, setSimRooms] = useState('4');
  const [users, setUsers] = useState<User[]>([]);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // New user form (Admin only)
  const [newUsername, setNewUsername] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newRole, setNewRole] = useState<'nurse' | 'admin'>('nurse');
  const [newPassword, setNewPassword] = useState('');
  const [userError, setUserError] = useState<string | null>(null);

  const loadAll = async () => {
    const res = await settingsApi.getAll();
    setStatus(res.system_status);
    const policy = res.settings.find((s) => s.key === 'triage_policy');
    if (policy) {
      setThreshold(String(policy.value_json.abstention_confidence_threshold ?? 0.45));
      setSimRooms(String(policy.value_json.simulation_consultation_rooms ?? 4));
    }
    if (isAdmin) {
      const u = await authApi.listUsers();
      setUsers(u);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    await settingsApi.update('triage_policy', {
      abstention_confidence_threshold: Number(threshold),
      simulation_consultation_rooms: Number(simRooms),
      require_clinical_action_for_alerts: true,
      validation_mode: 'DEV_ONLY_UNVALIDATED',
      demo_mode: true,
    });
    setSavedMsg('Safety policy persisted to PostgreSQL and logged in audit trail.');
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserError(null);
    try {
      await authApi.createUser({
        username: newUsername.trim(),
        email: newEmail.trim(),
        full_name: newFullName.trim(),
        role: newRole,
        password: newPassword,
      });
      setNewUsername('');
      setNewEmail('');
      setNewFullName('');
      setNewPassword('');
      const u = await authApi.listUsers();
      setUsers(u);
    } catch (err: unknown) {
      setUserError(
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
          'Failed to create staff account.'
      );
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">System Settings & Administration</h1>
        <p className="text-sm text-slate-500">
          System telemetry, ML artifact status, abstention policy thresholds, and RBAC accounts
        </p>
      </div>

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          {savedMsg}
        </div>
      )}

      {/* System Diagnostics */}
      {status && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Database className="h-4 w-4 text-blue-600" />
              Database Runtime Status
            </div>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500">Status</dt>
                <dd className="font-semibold text-emerald-700">
                  {status.database.connected ? 'Connected' : 'Disconnected'}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Dialect</dt>
                <dd className="font-mono text-slate-800">{status.database.dialect}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Managed Local pgserver</dt>
                <dd className="font-mono text-slate-800">{String(status.database.managed_pgserver)}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Server Version</dt>
                <dd className="mt-0.5 rounded bg-slate-50 p-2 font-mono text-[11px] text-slate-700">
                  {status.database.server_version}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Cpu className="h-4 w-4 text-slate-700" />
              ML Artifact & Security Posture
            </div>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500">Model Version</dt>
                <dd className="font-mono text-slate-800">{String(status.ml_model.model_version)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Validation Status</dt>
                <dd className="font-semibold text-amber-700">{String(status.ml_model.validation_status)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Calibration Error (ECE)</dt>
                <dd className="font-mono text-slate-800">
                  {String(status.ml_model.val_expected_calibration_error)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Environment / Demo Mode</dt>
                <dd className="font-mono text-slate-800">
                  {status.environment} / demo={String(status.demo_mode)}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      {/* Safety Policy Configuration */}
      <form onSubmit={handleSavePolicy} className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Triage Safety & Abstention Policy</h2>
            <p className="text-xs text-slate-500">
              Controls confidence abstention cutoff and queue simulation defaults
            </p>
          </div>
          {!isAdmin && (
            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
              <Lock className="h-3.5 w-3.5" /> Admin required
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Abstention Confidence Threshold (0.10 – 0.95)
            </label>
            <input
              type="number"
              step="0.05"
              min="0.1"
              max="0.95"
              disabled={!isAdmin}
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Default Consultation Rooms (Simulation)
            </label>
            <input
              type="number"
              min="1"
              max="20"
              disabled={!isAdmin}
              value={simRooms}
              onChange={(e) => setSimRooms(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums disabled:bg-slate-50"
            />
          </div>
        </div>

        {isAdmin && (
          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Save className="h-3.5 w-3.5" /> Save Safety Policy
            </button>
          </div>
        )}
      </form>

      {/* RBAC Staff Management (Admin only) */}
      {isAdmin && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">Authorized Clinical Staff</h2>
            <div className="divide-y divide-slate-100 text-xs">
              {users.map((u) => (
                <div key={u.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <div className="font-semibold text-slate-900">{u.full_name}</div>
                    <div className="text-slate-500">
                      @{u.username} · {u.email}
                    </div>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase text-slate-800">
                    {u.role}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handleCreateUser} className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <UserPlus className="h-4 w-4 text-blue-600" /> Provision Staff Account
            </h2>
            {userError && <div className="mb-3 rounded bg-red-50 p-2 text-xs text-red-700">{userError}</div>}
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="Username"
                  className="rounded-lg border border-slate-300 px-3 py-2"
                />
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as 'nurse' | 'admin')}
                  className="rounded-lg border border-slate-300 px-3 py-2"
                >
                  <option value="nurse">Nurse</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <input
                required
                value={newFullName}
                onChange={(e) => setNewFullName(e.target.value)}
                placeholder="Full Name & Clinical Title"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
              <input
                required
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="Staff Email"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
              <input
                required
                type="password"
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Initial Password (min 8 chars)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800"
              >
                Create Staff Account
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
