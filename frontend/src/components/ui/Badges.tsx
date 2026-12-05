import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, ShieldAlert } from 'lucide-react';

export const TriageLevelBadge: React.FC<{ level: number | null; abstained?: boolean }> = ({
  level,
  abstained = false,
}) => {
  if (abstained && level === null) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-rose-300 bg-rose-950 px-2.5 py-0.5 text-[11px] font-semibold text-rose-50">
        <AlertTriangle className="h-3.5 w-3.5 text-rose-300" />
        ABSTAIN — NURSE NOW
      </span>
    );
  }

  switch (level) {
    case 1:
      return (
        <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-red-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
          <ShieldAlert className="h-3.5 w-3.5" />
          L1 · RESUSCITATION
        </span>
      );
    case 2:
      return (
        <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
          L2 · EMERGENT
        </span>
      );
    case 3:
      return (
        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
          L3 · URGENT
        </span>
      );
    case 4:
      return (
        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
          L4 · LESS URGENT
        </span>
      );
    case 5:
      return (
        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
          L5 · NON-URGENT
        </span>
      );
    default:
      return (
        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
          PENDING TRIAGE
        </span>
      );
  }
};

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const map: Record<string, { cls: string; icon?: React.ReactNode; label: string }> = {
    WAITING: {
      cls: 'border-amber-200 bg-amber-50 text-amber-800',
      icon: <Clock className="h-3 w-3" />,
      label: 'Waiting',
    },
    UNDER_ASSESSMENT: {
      cls: 'border-blue-200 bg-blue-50 text-blue-800',
      label: 'Under Assessment',
    },
    IN_CONSULTATION: {
      cls: 'border-indigo-200 bg-indigo-50 text-indigo-800',
      label: 'In Consultation',
    },
    COMPLETED: {
      cls: 'border-emerald-200 bg-emerald-50 text-emerald-700',
      icon: <CheckCircle2 className="h-3 w-3" />,
      label: 'Completed',
    },
    REGISTERED: {
      cls: 'border-slate-200 bg-slate-100 text-slate-700',
      label: 'Registered',
    },
    ASSESSED: {
      cls: 'border-blue-200 bg-blue-50 text-blue-800',
      label: 'Assessed',
    },
    ABSTAINED_NEEDS_NURSE: {
      cls: 'border-red-300 bg-red-50 text-red-800',
      icon: <AlertTriangle className="h-3 w-3" />,
      label: 'Nurse Review Required',
    },
    ACTIVE: {
      cls: 'border-red-600 bg-red-600 text-white',
      label: 'ACTIVE ALERT',
    },
    ACKNOWLEDGED: {
      cls: 'border-amber-300 bg-amber-100 text-amber-900',
      label: 'Acknowledged',
    },
    RESOLVED: {
      cls: 'border-emerald-200 bg-emerald-50 text-emerald-700',
      label: 'Resolved',
    },
  };

  const entry = map[status] ?? { cls: 'border-slate-200 bg-slate-100 text-slate-700', label: status };
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${entry.cls}`}>
      {entry.icon}
      {entry.label}
    </span>
  );
};
