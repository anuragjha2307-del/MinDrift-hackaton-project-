import React from 'react';
import { Gauge, ShieldAlert, ShieldCheck, ShieldQuestion } from 'lucide-react';

const LEVEL_CONFIG = {
  LOW: {
    label: 'LOW RISK',
    color: '#059669',
    track: '#d1fae5',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    description: 'Ready to quote and begin execution with clear scope boundaries.',
    Icon: ShieldCheck,
  },
  MODERATE: {
    label: 'MODERATE RISK',
    color: '#d97706',
    track: '#fef3c7',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    description: 'Minor clarifications required before locking fixed timeline or price.',
    Icon: ShieldQuestion,
  },
  HIGH: {
    label: 'HIGH RISK',
    color: '#e11d48',
    track: '#ffe4e6',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    description: 'Severe ambiguity detected; high risk of scope creep and rework if started now.',
    Icon: ShieldAlert,
  },
};

/**
 * RiskMeter displays an animated 0–100 semicircular speedometer gauge,
 * accessible risk level badge (icon + text), and exact deterministic breakdown.
 */
export default function RiskMeter({ score = 0, level = 'LOW', breakdown = null, hasAnalysis = false }) {
  const clamped = hasAnalysis ? Math.max(0, Math.min(100, Math.round(Number(score) || 0))) : 0;
  const config = hasAnalysis
    ? LEVEL_CONFIG[level] || LEVEL_CONFIG.HIGH
    : {
        label: 'PENDING',
        color: '#64748b',
        track: '#e2e8f0',
        badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
        description: 'Run an analysis to calculate the deterministic Scope Creep Risk Score.',
        Icon: Gauge,
      };
  const StatusIcon = config.Icon;

  // Semicircle arc math (radius 76, center 100,104)
  const radius = 76;
  const circumference = Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);
  // Needle rotates from -90deg (score 0) to +90deg (score 100)
  const needleAngle = -90 + (clamped / 100) * 180;

  const missingCore = breakdown?.missing_core_fields ?? 0;
  const unclearItems = breakdown?.unclear_items ?? 0;
  const vagueTerms = breakdown?.vague_modifiers ?? 0;

  return (
    <section
      aria-label="Scope Creep Risk Meter"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
            <Gauge className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-slate-900">Scope Creep Risk Meter</h2>
            <p className="text-xs text-slate-500">Deterministic 0–100 ambiguity index</p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold tracking-wide ${config.badgeClass}`}
        >
          <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
          {config.label}
        </span>
      </div>

      {/* Animated SVG Semicircular Speedometer */}
      <div className="relative mx-auto mt-1 flex max-w-[260px] flex-col items-center">
        <svg
          viewBox="0 0 200 124"
          className="w-full overflow-visible"
          role="img"
          aria-label={
            hasAnalysis
              ? `Risk score ${clamped} out of 100, ${config.label}`
              : 'Risk score pending analysis'
          }
        >
          {/* Segmented background guide arcs */}
          <path
            d="M 24 104 A 76 76 0 0 1 176 104"
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="16"
            strokeLinecap="round"
          />

          {/* Active progress arc */}
          <path
            d="M 24 104 A 76 76 0 0 1 176 104"
            fill="none"
            stroke={config.color}
            strokeWidth="16"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{
              transition: 'stroke-dashoffset 650ms cubic-bezier(0.22, 1, 0.36, 1), stroke 350ms ease',
            }}
          />

          {/* Animated speedometer needle */}
          <g
            style={{
              transform: `rotate(${needleAngle}deg)`,
              transformOrigin: '100px 104px',
              transition: 'transform 650ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <line
              x1="100"
              y1="104"
              x2="100"
              y2="42"
              stroke="#0f172a"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <circle cx="100" cy="104" r="6" fill="#0f172a" />
            <circle cx="100" cy="104" r="2.5" fill="#ffffff" />
          </g>

          {/* Scale labels */}
          <text x="16" y="120" className="fill-slate-400 text-[9px] font-semibold">
            0
          </text>
          <text x="94" y="11" className="fill-slate-400 text-[9px] font-semibold">
            50
          </text>
          <text x="172" y="120" className="fill-slate-400 text-[9px] font-semibold">
            100
          </text>
        </svg>

        <div className="-mt-2 flex flex-col items-center">
          <div className="flex items-baseline gap-1">
            <span
              className="text-4xl font-extrabold tracking-tight tabular-nums"
              style={{ color: config.color }}
            >
              {hasAnalysis ? clamped : '—'}
            </span>
            <span className="text-sm font-semibold text-slate-400">/ 100</span>
          </div>
          <p className="mt-1 text-center text-xs leading-relaxed text-slate-600">
            {config.description}
          </p>
        </div>
      </div>

      {/* Deterministic Formula Breakdown */}
      <div className="mt-4 grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-rose-100 bg-rose-50/60 p-2.5 text-center">
          <div className="text-lg font-bold text-rose-700 tabular-nums">{missingCore}</div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-rose-700/80">
            Missing Core
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-rose-600 tabular-nums">
            +{missingCore * 18} pts
          </div>
        </div>
        <div className="rounded-xl border border-amber-100 bg-amber-50/60 p-2.5 text-center">
          <div className="text-lg font-bold text-amber-700 tabular-nums">{unclearItems}</div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-700/80">
            Unclear Items
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-amber-600 tabular-nums">
            +{unclearItems * 12} pts
          </div>
        </div>
        <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-2.5 text-center">
          <div className="text-lg font-bold text-sky-700 tabular-nums">{vagueTerms}</div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-sky-700/80">
            Vague Terms
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-sky-600 tabular-nums">
            +{vagueTerms * 5} pts
          </div>
        </div>
      </div>

      <p className="mt-2.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-center font-mono text-[10px] text-slate-500">
        min(100, Missing×18 + Unclear×12 + Vague×5)
      </p>
    </section>
  );
}

