import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  HelpCircle,
  Quote,
  XCircle,
} from 'lucide-react';

const STATUS_META = {
  CONFIRMED: {
    label: 'Confirmed',
    cardBorder: 'border-emerald-200 hover:border-emerald-300',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    quoteBg: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    accentBar: 'bg-emerald-500',
    Icon: CheckCircle2,
  },
  UNCLEAR: {
    label: 'Unclear',
    cardBorder: 'border-amber-200 hover:border-amber-300',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-200',
    quoteBg: 'bg-amber-50 border-amber-200 text-amber-900',
    accentBar: 'bg-amber-500',
    Icon: AlertTriangle,
  },
  MISSING: {
    label: 'Missing',
    cardBorder: 'border-rose-200 hover:border-rose-300',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
    quoteBg: 'bg-slate-50 border-slate-200 text-slate-500',
    accentBar: 'bg-rose-500',
    Icon: XCircle,
  },
};

const FILTER_TABS = [
  { id: 'ALL', label: 'All Items' },
  { id: 'CONFIRMED', label: 'Confirmed' },
  { id: 'UNCLEAR', label: 'Unclear' },
  { id: 'MISSING', label: 'Missing' },
];

/**
 * StatusBoard renders the Three-Status Review cards (CONFIRMED, UNCLEAR, MISSING)
 * with verbatim source_quote badges and accessible icon + text indicators.
 */
export default function StatusBoard({ items = [] }) {
  const [activeFilter, setActiveFilter] = useState('ALL');

  const counts = useMemo(() => {
    const map = { ALL: items.length, CONFIRMED: 0, UNCLEAR: 0, MISSING: 0 };
    items.forEach((item) => {
      if (map[item.status] !== undefined) map[item.status] += 1;
    });
    return map;
  }, [items]);

  const filteredItems = useMemo(() => {
    if (activeFilter === 'ALL') {
      const order = { MISSING: 0, UNCLEAR: 1, CONFIRMED: 2 };
      return [...items].sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9));
    }
    return items.filter((item) => item.status === activeFilter);
  }, [items, activeFilter]);

  return (
    <section
      aria-label="Three-Status Requirement Review"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
            <ClipboardList className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-slate-900">Three-Status Review Board</h2>
            <p className="text-xs text-slate-500">
              Every requirement is backed by a verified quote or flagged as missing
            </p>
          </div>
        </div>

        {/* Filter tabs */}
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter requirements by status">
          {FILTER_TABS.map((tab) => {
            const isActive = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                  isActive
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {tab.label}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                    isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {counts[tab.id]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
          No items in this bucket yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filteredItems.map((item) => {
            const meta = STATUS_META[item.status] || STATUS_META.UNCLEAR;
            const StatusIcon = meta.Icon;
            return (
              <article
                key={item.id}
                className={`relative overflow-hidden rounded-xl border bg-white p-4 transition-colors ${meta.cardBorder}`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute inset-y-0 left-0 w-1 ${meta.accentBar}`}
                />
                <div className="mb-2 flex items-start justify-between gap-2">
                  <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-700">
                    {item.category}
                  </span>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${meta.badgeClass}`}
                  >
                    <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    {meta.label}
                  </span>
                </div>

                <h3 className="text-sm font-bold text-slate-900">{item.label}</h3>

                {/* Verbatim source quote badge */}
                <div
                  className={`mt-2.5 flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs ${meta.quoteBg}`}
                >
                  <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
                  {item.source_quote ? (
                    <span>
                      <span className="sr-only">Verified verbatim source quote: </span>
                      <span className="font-medium">&ldquo;{item.source_quote}&rdquo;</span>
                    </span>
                  ) : (
                    <span className="italic">No verbatim quote — not stated in request.</span>
                  )}
                </div>

                {/* Clarification prompt for UNCLEAR/MISSING */}
                {item.clarification_needed && (
                  <div className="mt-2.5 flex items-start gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-xs text-slate-700">
                    <HelpCircle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600"
                      aria-hidden="true"
                    />
                    <span>{item.clarification_needed}</span>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

