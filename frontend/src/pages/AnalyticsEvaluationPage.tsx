import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Clock,
  FlaskConical,
  RefreshCw,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { analyticsApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { ModelEvaluation, WaitingTimeComparison } from '../types';

export const AnalyticsEvaluationPage: React.FC = () => {
  const { isAdmin } = useAuth();
  const [evaluation, setEvaluation] = useState<ModelEvaluation | null>(null);
  const [waiting, setWaiting] = useState<WaitingTimeComparison | null>(null);
  const [numRooms, setNumRooms] = useState(4);
  const [loadingEval, setLoadingEval] = useState(true);
  const [loadingWait, setLoadingWait] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  const loadEval = async () => {
    setLoadingEval(true);
    try {
      const data = await analyticsApi.evaluation();
      setEvaluation(data);
    } finally {
      setLoadingEval(false);
    }
  };

  const loadWaiting = async (rooms: number) => {
    setLoadingWait(true);
    try {
      const data = await analyticsApi.waitingTime(rooms);
      setWaiting(data);
    } finally {
      setLoadingWait(false);
    }
  };

  useEffect(() => {
    loadEval();
    loadWaiting(numRooms);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRoomChange = (rooms: number) => {
    setNumRooms(rooms);
    loadWaiting(rooms);
  };

  const handleEvalUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoadingEval(true);
    setMessage(null);
    try {
      const data = await analyticsApi.uploadEvaluationCsv(file, false);
      setEvaluation(data);
      setMessage(`Evaluated uploaded file "${file.name}" without hidden-label leakage.`);
    } catch (err: unknown) {
      setMessage(
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
          'Failed to evaluate uploaded CSV.'
      );
    } finally {
      setLoadingEval(false);
    }
  };

  const handleArrivalUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoadingWait(true);
    setMessage(null);
    try {
      const data = await analyticsApi.uploadArrivalLogCsv(file, numRooms);
      setWaiting(data);
      setMessage(`Simulated waiting-time comparison on uploaded arrival log "${file.name}".`);
    } catch (err: unknown) {
      setMessage(
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
          'Failed to simulate uploaded arrival log.'
      );
    } finally {
      setLoadingWait(false);
    }
  };

  const handleRetrain = async () => {
    setMessage(null);
    await analyticsApi.retrain();
    await loadEval();
    setMessage('Retrained development model strictly on train split and re-evaluated hold-out test split.');
  };

  const waitChartData = waiting
    ? [
        {
          metric: 'Overall Avg',
          FCFS: waiting.fcfs_baseline.avg_wait_minutes,
          Priority: waiting.priority_scheduling.avg_wait_minutes,
        },
        {
          metric: 'Overall Median',
          FCFS: waiting.fcfs_baseline.median_wait_minutes,
          Priority: waiting.priority_scheduling.median_wait_minutes,
        },
        {
          metric: 'Overall Max',
          FCFS: waiting.fcfs_baseline.max_wait_minutes,
          Priority: waiting.priority_scheduling.max_wait_minutes,
        },
        {
          metric: 'Emergency Avg (L1-L2)',
          FCFS: waiting.fcfs_baseline.emergency_avg_wait_minutes,
          Priority: waiting.priority_scheduling.emergency_avg_wait_minutes,
        },
        {
          metric: 'Emergency Max (L1-L2)',
          FCFS: waiting.fcfs_baseline.emergency_max_wait_minutes,
          Priority: waiting.priority_scheduling.emergency_max_wait_minutes,
        },
      ]
    : [];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Analytics, Asymmetric Safety Evaluation & Queue Simulation
          </h1>
          <p className="text-sm text-slate-500">
            Hold-out test metrics (~20x under-triage penalty) and FCFS vs Priority waiting-time comparison
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={handleRetrain}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retrain ML Model
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              loadEval();
              loadWaiting(numRooms);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Re-Run Benchmarks
          </button>
        </div>
      </div>

      {message && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs font-medium text-blue-900">
          {message}
        </div>
      )}

      {/* SECTION A: MODEL EVALUATION */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              A. Triage Safety & Asymmetric Cost Evaluation
            </h2>
            <p className="text-xs text-slate-500">
              Hidden ground-truth labels are strictly isolated from model inference during evaluation.
            </p>
          </div>
          {isAdmin && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
              <Upload className="h-3.5 w-3.5" />
              Upload Evaluation CSV
              <input type="file" accept=".csv" onChange={handleEvalUpload} className="hidden" />
            </label>
          )}
        </div>

        {evaluation && (
          <>
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
              <FlaskConical className="mr-1.5 inline h-4 w-4 text-amber-700" />
              <strong>{evaluation.dataset_source}:</strong> {evaluation.validation_disclaimer} (Train:{' '}
              {evaluation.train_samples} · Val: {evaluation.validation_samples} · Test:{' '}
              {evaluation.total_test_samples})
            </div>

            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-xs font-medium text-slate-500">Emergency Recall (L1–L2)</div>
                <div className="mt-1.5 text-2xl font-semibold text-emerald-700 tabular-nums">
                  {(evaluation.emergency_recall * 100).toFixed(1)}%
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  With Abstention: {(evaluation.emergency_coverage_with_abstention * 100).toFixed(1)}%
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-xs font-medium text-slate-500">Weighted Asymmetric Error</div>
                <div className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
                  {evaluation.weighted_asymmetric_error_score.toFixed(4)}
                </div>
                <div className="mt-1 text-[11px] text-slate-400">{evaluation.asymmetric_penalty_ratio}</div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-xs font-medium text-slate-500">Under-Triage / Over-Triage</div>
                <div className="mt-1.5 text-lg font-semibold text-slate-900 tabular-nums">
                  <span className="text-red-600">{(evaluation.under_triage_rate * 100).toFixed(2)}%</span>
                  <span className="mx-1.5 text-slate-300">/</span>
                  <span className="text-amber-600">{(evaluation.over_triage_rate * 100).toFixed(2)}%</span>
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  Abstention rate: {(evaluation.abstention_rate * 100).toFixed(1)}%
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-xs font-medium text-slate-500">Dept Accuracy & Speed</div>
                <div className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
                  {(evaluation.department_accuracy * 100).toFixed(1)}%
                </div>
                <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
                  Avg time: {evaluation.average_assessment_time_ms.toFixed(1)} ms/case
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Confusion Matrix */}
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="mb-1 text-sm font-semibold text-slate-900">
                  5×5 Triage Confusion Matrix (Evaluated N={evaluation.evaluated_samples})
                </h3>
                <p className="mb-4 text-xs text-slate-500">
                  Rows = True Acuity (1=Critical .. 5=Non-Urgent), Columns = Predicted Acuity. Upper-right cells
                  represent dangerous under-triage.
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-center text-xs tabular-nums">
                    <thead>
                      <tr className="bg-slate-50 text-slate-600">
                        <th className="border border-slate-200 px-2.5 py-2 text-left">True \ Pred</th>
                        {evaluation.labels.map((l) => (
                          <th key={l} className="border border-slate-200 px-2.5 py-2">
                            L{l}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {evaluation.confusion_matrix.map((row, rIdx) => (
                        <tr key={rIdx}>
                          <td className="border border-slate-200 bg-slate-50 px-2.5 py-2 text-left font-semibold text-slate-700">
                            True L{evaluation.labels[rIdx]}
                          </td>
                          {row.map((val, cIdx) => {
                            const isDiag = rIdx === cIdx;
                            const isSevereUnder = rIdx <= 1 && cIdx > rIdx && val > 0;
                            return (
                              <td
                                key={cIdx}
                                className={`border border-slate-200 px-2.5 py-2 font-mono ${
                                  isSevereUnder
                                    ? 'bg-red-100 font-bold text-red-800'
                                    : isDiag
                                      ? 'bg-emerald-50 font-semibold text-emerald-800'
                                      : val > 0
                                        ? 'bg-amber-50 text-amber-800'
                                        : 'text-slate-400'
                                }`}
                              >
                                {val}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Per-level Precision / Recall */}
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="mb-1 text-sm font-semibold text-slate-900">Per-Level Precision, Recall & F1</h3>
                <p className="mb-4 text-xs text-slate-500">
                  Abstained cases ({evaluation.abstained_samples}) are excluded from direct level matrix and
                  reported separately.
                </p>
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2">Acuity Level</th>
                      <th className="px-3 py-2">Support</th>
                      <th className="px-3 py-2">Precision</th>
                      <th className="px-3 py-2">Recall</th>
                      <th className="px-3 py-2">F1</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {evaluation.per_level_metrics.map((m) => (
                      <tr key={m.level}>
                        <td className="px-3 py-2 font-medium text-slate-900">Level {m.level}</td>
                        <td className="px-3 py-2 font-mono">{m.support}</td>
                        <td className="px-3 py-2 font-mono">{(m.precision * 100).toFixed(1)}%</td>
                        <td className="px-3 py-2 font-mono">{(m.recall * 100).toFixed(1)}%</td>
                        <td className="px-3 py-2 font-mono font-semibold">{(m.f1 * 100).toFixed(1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
        {loadingEval && !evaluation && <div className="text-xs text-slate-500">Running evaluation...</div>}
      </section>

      {/* SECTION B: WAITING-TIME COMPARISON */}
      <section className="space-y-4 border-t border-slate-200 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              B. Waiting-Time Comparison: FCFS Baseline vs Priority Scheduling
            </h2>
            <p className="text-xs text-slate-500">
              Discrete-event arrival-log simulation clearly separated from measured live database wait times.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
              Consultation Rooms:
              <select
                value={numRooms}
                onChange={(e) => handleRoomChange(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
              >
                {[2, 3, 4, 5, 6, 8].map((r) => (
                  <option key={r} value={r}>
                    {r} Rooms
                  </option>
                ))}
              </select>
            </label>
            {isAdmin && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                <Upload className="h-3.5 w-3.5" />
                Upload Arrival Log CSV
                <input type="file" accept=".csv" onChange={handleArrivalUpload} className="hidden" />
              </label>
            )}
          </div>
        </div>

        {waiting && (
          <>
            <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-950">
              <ShieldAlert className="mr-1.5 inline h-4 w-4 text-blue-700" />
              <strong>SIMULATED ESTIMATE:</strong> {waiting.simulation_disclaimer}
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-xs font-medium text-slate-500">Emergency Avg Wait (Simulated)</div>
                <div className="mt-1.5 flex items-baseline gap-2 tabular-nums">
                  <span className="text-sm text-slate-400 line-through">
                    {waiting.fcfs_baseline.emergency_avg_wait_minutes}m
                  </span>
                  <span className="text-2xl font-semibold text-emerald-700">
                    {waiting.priority_scheduling.emergency_avg_wait_minutes}m
                  </span>
                </div>
                <div className="mt-1 text-[11px] font-medium text-emerald-700">
                  Reduction: {waiting.emergency_avg_reduction_minutes} min (
                  {waiting.emergency_avg_reduction_pct}%)
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-xs font-medium text-slate-500">Overall Avg / Median Wait (Simulated)</div>
                <div className="mt-1.5 text-xl font-semibold text-slate-900 tabular-nums">
                  FCFS {waiting.fcfs_baseline.avg_wait_minutes}m · Priority{' '}
                  {waiting.priority_scheduling.avg_wait_minutes}m
                </div>
                <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                  Median: {waiting.fcfs_baseline.median_wait_minutes}m →{' '}
                  {waiting.priority_scheduling.median_wait_minutes}m
                </div>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
                <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
                  <span>Measured Live System Queue</span>
                  <Clock className="h-4 w-4 text-emerald-700" />
                </div>
                <div className="mt-1.5 text-lg font-semibold text-slate-900 tabular-nums">
                  {waiting.measured_live_stats.measured_avg_wait_minutes !== null
                    ? `${waiting.measured_live_stats.measured_avg_wait_minutes}m avg`
                    : 'No completed live visits yet'}
                </div>
                <div className="mt-1 text-[11px] text-slate-600 tabular-nums">
                  Live database · {waiting.measured_live_stats.currently_waiting_count} waiting ·{' '}
                  {waiting.measured_live_stats.completed_or_seen_count} seen
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="mb-3 text-sm font-semibold text-slate-900">
                Simulated Waiting Time Comparison (Minutes · {waiting.arrival_log_name})
              </h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={waitChartData} margin={{ top: 8, right: 16, left: -8, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="metric" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} unit="m" />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="FCFS" name="FCFS Baseline (Simulated)" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                    <Bar
                      dataKey="Priority"
                      name="Priority Scheduling (Simulated)"
                      fill="#0B5E57"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </>
        )}
        {loadingWait && !waiting && <div className="text-xs text-slate-500">Running queue simulation...</div>}
      </section>
    </div>
  );
};
