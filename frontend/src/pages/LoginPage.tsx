import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, AlertCircle, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { LanguageTabs, useLanguage } from '../context/LanguageContext';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(username, password);
      navigate('/');
    } catch {
      setError('Invalid staff credentials or inactive account.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (role: 'admin' | 'nurse') => {
    if (role === 'admin') {
      setUsername('admin');
      setPassword('Admin@OPD2026');
    } else {
      setUsername('nurse');
      setPassword('Nurse@OPD2026');
    }
    setError(null);
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0B5E57] text-white">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-slate-900">{t('login_title')}</h1>
              <p className="text-xs text-slate-500">{t('login_subtitle')}</p>
            </div>
          </div>
          <LanguageTabs compact />
        </div>

        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              {t('login_username')}
            </label>
            <input
              type="text"
              name="hc01_username"
              autoComplete="off"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin or nurse"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#0B5E57] focus:outline-none focus:ring-2 focus:ring-[#0B5E57]/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              {t('login_password')}
            </label>
            <div className="relative">
              <input
                type="password"
                name="hc01_password"
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter staff password"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-9 text-sm text-slate-900 focus:border-[#0B5E57] focus:outline-none focus:ring-2 focus:ring-[#0B5E57]/20"
              />
              <Lock className="absolute right-3 top-2.5 h-4 w-4 text-slate-400" />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#0B5E57] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#094c46] disabled:opacity-50"
          >
            {submitting ? 'Authenticating...' : t('login_submit')}
          </button>
        </form>

        <div className="mt-6 border-t border-slate-200 pt-5">
          <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {t('login_demo_header')}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => fillDemo('nurse')}
              className="flex flex-col items-start rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left transition hover:bg-slate-100"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <UserCheck className="h-3.5 w-3.5 text-[#0B5E57]" />
                {t('login_fill_nurse')}
              </span>
              <span className="mt-0.5 font-mono text-[10px] text-slate-500">nurse / Nurse@OPD2026</span>
            </button>
            <button
              type="button"
              onClick={() => fillDemo('admin')}
              className="flex flex-col items-start rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left transition hover:bg-slate-100"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <ShieldCheck className="h-3.5 w-3.5 text-slate-900" />
                {t('login_fill_admin')}
              </span>
              <span className="mt-0.5 font-mono text-[10px] text-slate-500">admin / Admin@OPD2026</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
