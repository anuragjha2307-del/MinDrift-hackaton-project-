import React, { useId, useMemo } from 'react';
import { AlertTriangle, CheckCircle2, Flame, Info } from 'lucide-react';

const SEVERITY_STYLES = {
  high: {
    chip: 'bg-rose-100 text-rose-900 border-b-2 border-rose-500 hover:bg-rose-200/80 focus-visible:ring-rose-400',
    badge: 'bg-rose-100 text-rose-800 border-rose-200',
    label: 'High Risk Term',
  },
  medium: {
    chip: 'bg-amber-100 text-amber-900 border-b-2 border-amber-500 hover:bg-amber-200/80 focus-visible:ring-amber-400',
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
    label: 'Medium Risk Term',
  },
  low: {
    chip: 'bg-sky-100 text-sky-900 border-b-2 border-sky-500 hover:bg-sky-200/80 focus-visible:ring-sky-400',
    badge: 'bg-sky-100 text-sky-800 border-sky-200',
    label: 'Low Risk Term',
  },
};

function HighlightToken({ text, modifier, tooltipId }) {
  const style = SEVERITY_STYLES[modifier.severity] || SEVERITY_STYLES.medium;

  return (
    <span className="br-tooltip-trigger relative inline-block align-baseline">
      <button
        type="button"
        aria-describedby={tooltipId}
        className={`inline cursor-help rounded-sm px-0.5 font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 ${style.chip}`}
      >
        {text}
      </button>
      <span
        id={tooltipId}
        role="tooltip"
        className="br-tooltip-panel pointer-events-none absolute left-0 top-full z-40 mt-2 w-64 max-w-[calc(100vw-4rem)] rounded-xl border border-slate-700 bg-slate-900 p-3 text-left text-xs leading-relaxed text-slate-100 shadow-elevated"
      >
        <span className="mb-1 flex items-center justify-between gap-2">
          <span className="font-mono font-semibold text-teal-300">
            &ldquo;{modifier.term}&rdquo;
          </span>
          <span
            className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
              modifier.severity === 'high'
                ? 'bg-rose-500/25 text-rose-200'
                : modifier.severity === 'medium'
                  ? 'bg-amber-500/25 text-amber-200'
                  : 'bg-sky-500/25 text-sky-200'
            }`}
          >
            {modifier.severity}
          </span>
        </span>
        <span className="block text-slate-200">{modifier.risk_reason}</span>
        <span
          aria-hidden="true"
          className="absolute bottom-full left-4 border-[6px] border-transparent border-b-slate-900"
        />
      </span>
    </span>
  );
}

/**
 * AmbiguityHeatmap renders the raw client message with inline color-coded
 * highlights on vague modifiers and accessible hover/focus risk tooltips.
 */
export default function AmbiguityHeatmap({ rawMessage = '', modifiers = [], hasAnalysis = false }) {
  const baseId = useId();

  const segments = useMemo(() => {
    if (!rawMessage) return [];
    if (!Array.isArray(modifiers) || modifiers.length === 0) {
      return [{ type: 'text', value: rawMessage, key: 'plain-0' }];
    }

    const sorted = [...modifiers]
      .filter(
        (m) =>
          typeof m.start_index === 'number' &&
          typeof m.end_index === 'number' &&
          m.start_index >= 0 &&
          m.end_index <= rawMessage.length &&
          m.end_index > m.start_index
      )
      .sort((a, b) => a.start_index - b.start_index);

    const out = [];
    let cursor = 0;

    sorted.forEach((mod, idx) => {
      if (mod.start_index < cursor) return; // skip overlap defensively
      if (mod.start_index > cursor) {
        out.push({
          type: 'text',
          value: rawMessage.slice(cursor, mod.start_index),
          key: `text-${cursor}-${mod.start_index}`,
        });
      }
      out.push({
        type: 'highlight',
        value: rawMessage.slice(mod.start_index, mod.end_index),
        modifier: mod,
        key: `hl-${mod.start_index}-${mod.end_index}-${idx}`,
      });
      cursor = mod.end_index;
    });

    if (cursor < rawMessage.length) {
      out.push({
        type: 'text',
        value: rawMessage.slice(cursor),
        key: `text-${cursor}-end`,
      });
    }
    return out;
  }, [rawMessage, modifiers]);

  return (
    <section
      aria-label="Ambiguity Heatmap"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
            <Flame className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-slate-900">Live Ambiguity Heatmap</h2>
            <p className="text-xs text-slate-500">
              Hover or focus highlighted words to inspect scope &amp; timeline risk
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums ${
            !hasAnalysis
              ? 'border-slate-200 bg-slate-100 text-slate-600'
              : modifiers.length > 0
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          {!hasAnalysis ? (
            <>Pending analysis</>
          ) : modifiers.length > 0 ? (
            <>
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              {modifiers.length} vague {modifiers.length === 1 ? 'term' : 'terms'} flagged
            </>
          ) : (
            <>
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              No vague buzzwords detected
            </>
          )}
        </span>
      </div>

      <div className="min-h-[5.5rem] rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-sm leading-7 text-slate-800 whitespace-pre-wrap break-words">
        {segments.length === 0 ? (
          <span className="italic text-slate-400">
            Run an analysis to highlight vague modifiers inside the client message.
          </span>
        ) : (
          segments.map((seg, idx) =>
            seg.type === 'text' ? (
              <React.Fragment key={seg.key}>{seg.value}</React.Fragment>
            ) : (
              <HighlightToken
                key={seg.key}
                text={seg.value}
                modifier={seg.modifier}
                tooltipId={`${baseId}-tip-${idx}`}
              />
            )
          )
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border-b-2 border-rose-500 bg-rose-200" />
          High ambiguity (e.g., ASAP, quickly, cheap)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border-b-2 border-amber-500 bg-amber-200" />
          Medium ambiguity (e.g., modern, simple, fast)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border-b-2 border-sky-500 bg-sky-200" />
          Low ambiguity (e.g., clean, nice)
        </span>
      </div>

      {modifiers.length > 0 && (
        <div className="mt-3 flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" aria-hidden="true" />
          <span>
            Each flagged modifier adds <strong className="font-semibold text-slate-800">+5 points</strong>{' '}
            to the deterministic Scope Creep Risk Score until replaced with measurable criteria.
          </span>
        </div>
      )}
    </section>
  );
}

