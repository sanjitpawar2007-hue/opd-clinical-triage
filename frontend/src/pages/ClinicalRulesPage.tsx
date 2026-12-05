import React, { useEffect, useState } from 'react';
import { Lock, Plus, ShieldCheck, Upload } from 'lucide-react';
import { rulesApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { ClinicalRule } from '../types';

export const ClinicalRulesPage: React.FC = () => {
  const { isAdmin } = useAuth();
  const [rules, setRules] = useState<ClinicalRule[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importJson, setImportJson] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Create Rule Form
  const [ruleCode, setRuleCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ClinicalRule['category']>('VITAL_THRESHOLD');
  const [action, setAction] = useState<ClinicalRule['action']>('OVERRIDE_EMERGENCY');
  const [targetLevel, setTargetLevel] = useState('1');
  const [targetDept, setTargetDept] = useState('EMERG');
  const [sourceTag, setSourceTag] = useState<ClinicalRule['source_tag']>('DEV_ONLY_UNVALIDATED');
  const [condText, setCondText] = useState('{"metric": "spo2", "op": "lt", "value": 90}');
  const [description, setDescription] = useState('');

  const loadRules = async () => {
    const data = await rulesApi.list();
    setRules(data);
  };

  useEffect(() => {
    loadRules();
  }, []);

  const handleToggle = async (rule: ClinicalRule) => {
    if (!isAdmin) return;
    await rulesApi.update(rule.id, { is_active: !rule.is_active });
    await loadRules();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const parsedCond = JSON.parse(condText);
      await rulesApi.create({
        rule_code: ruleCode.trim(),
        name: name.trim(),
        category,
        condition_json: parsedCond,
        target_level: targetLevel ? Number(targetLevel) : null,
        target_department_code: targetDept.trim() || null,
        action,
        priority_order: 50,
        source_tag: sourceTag,
        is_active: true,
        description: description.trim(),
      });
      setShowModal(false);
      setRuleCode('');
      setName('');
      await loadRules();
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { detail?: string } }; message?: string })?.response?.data?.detail ||
          (err as Error)?.message ||
          'Failed to create rule.'
      );
    }
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const parsed = JSON.parse(importJson);
      if (!Array.isArray(parsed)) throw new Error('JSON payload must be an array of rule definitions.');
      await rulesApi.importRules(parsed, true);
      setShowImportModal(false);
      setImportJson('');
      await loadRules();
    } catch (err: unknown) {
      setError((err as Error).message || 'Invalid rules JSON.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Deterministic Clinical Safety Rules
          </h1>
          <p className="text-sm text-slate-500">
            Mandatory safety overrides and abstention rules evaluated independently of ML predictions
          </p>
        </div>

        {isAdmin ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setShowImportModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Import Official Primer JSON
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setShowModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Clinical Rule
            </button>
          </div>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-500">
            <Lock className="h-3.5 w-3.5" /> Read-only for Nurse role (Admin required to modify)
          </span>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Rule Code</th>
                <th className="px-4 py-3 font-semibold">Rule & Condition</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-4 py-3 font-semibold">Action / Target</th>
                <th className="px-4 py-3 font-semibold">Source Tag</th>
                <th className="px-4 py-3 font-semibold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rules.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-semibold text-slate-900">{r.rule_code}</td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{r.name}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {r.description.replace(/^DEVELOPMENT PLACEHOLDER RULE \(UNVALIDATED\):\s*/i, '')}
                    </div>
                    <code className="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-700">
                      {JSON.stringify(r.condition_json)}
                    </code>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-slate-600">{r.category}</td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
                      {r.action}
                    </span>
                    {r.target_level && (
                      <span className="ml-1.5 font-semibold text-red-700">→ L{r.target_level}</span>
                    )}
                    {r.target_department_code && (
                      <span className="ml-1 font-mono text-[11px] text-slate-500">
                        ({r.target_department_code})
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {r.source_tag === 'OFFICIAL_CLINICAL_PRIMER' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                        <ShieldCheck className="h-3 w-3" /> Official Primer
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        Standard Protocol
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={!isAdmin}
                      onClick={() => handleToggle(r)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                        r.is_active
                          ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                          : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                      } disabled:cursor-not-allowed`}
                    >
                      {r.is_active ? 'Active' : 'Disabled'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Rule Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">Create Clinical Rule</h3>
            {error && <div className="mt-2 rounded bg-red-50 p-2 text-xs text-red-700">{error}</div>}
            <form onSubmit={handleCreate} className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold">Rule Code</label>
                  <input
                    required
                    value={ruleCode}
                    onChange={(e) => setRuleCode(e.target.value)}
                    placeholder="OFF-VITAL-001"
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Source Tag</label>
                  <select
                    value={sourceTag}
                    onChange={(e) => setSourceTag(e.target.value as ClinicalRule['source_tag'])}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                  >
                    <option value="DEV_ONLY_UNVALIDATED">DEV_ONLY_UNVALIDATED</option>
                    <option value="OFFICIAL_CLINICAL_PRIMER">OFFICIAL_CLINICAL_PRIMER</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Rule Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Severe Hypoxemia Override"
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block font-semibold">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ClinicalRule['category'])}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5"
                  >
                    <option value="VITAL_THRESHOLD">VITAL_THRESHOLD</option>
                    <option value="RED_FLAG_SYMPTOM">RED_FLAG_SYMPTOM</option>
                    <option value="MISSING_VITAL">MISSING_VITAL</option>
                    <option value="ABSTENTION">ABSTENTION</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Action</label>
                  <select
                    value={action}
                    onChange={(e) => setAction(e.target.value as ClinicalRule['action'])}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5"
                  >
                    <option value="OVERRIDE_EMERGENCY">OVERRIDE_EMERGENCY</option>
                    <option value="ESCALATE">ESCALATE</option>
                    <option value="ABSTAIN">ABSTAIN</option>
                    <option value="FLAG">FLAG</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Target Level</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={targetLevel}
                    onChange={(e) => setTargetLevel(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold">Target Department Code</label>
                  <input
                    value={targetDept}
                    onChange={(e) => setTargetDept(e.target.value)}
                    placeholder="EMERG / CARD / PULM"
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Description</label>
                  <input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Rule clinical rationale"
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Condition JSON</label>
                <textarea
                  rows={2}
                  value={condText}
                  onChange={(e) => setCondText(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-1.5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-4 py-1.5 font-semibold text-white"
                >
                  Save Rule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Official Rules Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">Import Official Clinical Rules JSON</h3>
            <p className="mt-1 text-xs text-slate-500">
              Replaces placeholder dev rules with an official ruleset array.
            </p>
            {error && <div className="mt-2 rounded bg-red-50 p-2 text-xs text-red-700">{error}</div>}
            <form onSubmit={handleImport} className="mt-4 space-y-3 text-xs">
              <textarea
                rows={8}
                required
                value={importJson}
                onChange={(e) => setImportJson(e.target.value)}
                placeholder='[{"rule_code":"OFF-1","name":"Official Hypoxia","category":"VITAL_THRESHOLD","condition_json":{"metric":"spo2","op":"lt","value":90},"target_level":1,"target_department_code":"EMERG","action":"OVERRIDE_EMERGENCY","source_tag":"OFFICIAL_CLINICAL_PRIMER"}]'
                className="w-full rounded-lg border border-slate-300 p-3 font-mono text-[11px]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-1.5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-4 py-1.5 font-semibold text-white"
                >
                  Import & Activate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
