import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Link2,
  Loader2,
  Lock,
  Send,
  XCircle,
} from 'lucide-react';
import { BriefReadyLogo } from '../components/Navbar.jsx';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

/**
 * Zero-Login Client Clarification Page rendered at #/magic/<token>.
 * Displays ONLY MISSING and UNCLEAR fields so clients can answer quickly
 * without creating an account, automatically updating the project brief.
 */
export default function MagicLinkPage({ token, onNavigateHome }) {
  const [linkData, setLinkData] = useState(null);
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorState, setErrorState] = useState(null);
  const [submitError, setSubmitError] = useState('');
  const [submitResult, setSubmitResult] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorState(null);

    fetch(`${API_BASE}/api/v1/magic-links/${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const msg =
            data?.detail?.message ||
            data?.message ||
            'Unable to load this clarification link.';
          throw { status: res.status, message: msg };
        }
        return data;
      })
      .then((data) => {
        if (cancelled) return;
        setLinkData(data);
        const initial = {};
        (data.open_questions || []).forEach((q) => {
          initial[q.id] = '';
        });
        setAnswers(initial);
      })
      .catch((err) => {
        if (cancelled) return;
        setErrorState({
          status: err?.status || 0,
          message: err?.message || 'Unable to reach the BriefReady server.',
        });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');

    const filledAnswers = (linkData?.open_questions || [])
      .map((q) => ({
        question_id: q.id,
        category: q.category,
        answer: (answers[q.id] || '').trim(),
      }))
      .filter((item) => item.answer.length > 0);

    if (filledAnswers.length === 0) {
      setSubmitError('Please answer at least one open question before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/magic-links/${encodeURIComponent(token)}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: filledAnswers }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSubmitError(
          data?.detail?.message || data?.message || 'Could not submit answers. Please try again.'
        );
        return;
      }
      setSubmitResult(data);
      setLinkData((prev) =>
        prev
          ? {
              ...prev,
              status: 'SUBMITTED',
              submitted_at: data.submitted_at,
              updated_analysis: data.updated_analysis,
              diff: data.diff,
            }
          : prev
      );
    } catch {
      setSubmitError('Network error while submitting your clarification answers.');
    } finally {
      setSubmitting(false);
    }
  };

  const expiresLabel = linkData?.expires_at
    ? new Date(linkData.expires_at).toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : '';

  const isAlreadySubmitted = linkData?.status === 'SUBMITTED';
  const finalDiff = submitResult?.diff || linkData?.diff;
  const finalAnalysis = submitResult?.updated_analysis || linkData?.updated_analysis;

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#0F172A]">
      {/* Minimal Client-Facing Header */}
      <header className="border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-4 px-4 sm:px-6">
          <button
            type="button"
            onClick={onNavigateHome}
            className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/20"
          >
            <BriefReadyLogo />
          </button>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-[#FAFAFA] px-3 py-1 text-[11px] font-semibold text-slate-700">
            <Lock className="h-3 w-3 text-teal-600" aria-hidden="true" />
            Zero-Login Client Link
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        {loading && (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-white p-14 shadow-card">
            <Loader2 className="h-6 w-6 animate-spin text-teal-600" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-slate-600">
              Loading clarification questions...
            </p>
          </div>
        )}

        {!loading && errorState && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-200/80 bg-white p-8 text-center shadow-card"
          >
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
              <XCircle className="h-6 w-6" aria-hidden="true" />
            </span>
            <h1 className="mt-4 font-display text-xl font-bold text-slate-900">
              {errorState.status === 410
                ? 'This Magic Link Has Expired'
                : 'Clarification Link Unavailable'}
            </h1>
            <p className="mt-2 text-sm text-slate-600">{errorState.message}</p>
            <button
              type="button"
              onClick={onNavigateHome}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#0F172A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Return to BriefReady
            </button>
          </div>
        )}

        {!loading && !errorState && linkData && isAlreadySubmitted && (
          <div className="rounded-2xl border border-emerald-200/80 bg-white p-8 shadow-card">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <h1 className="font-display text-2xl font-extrabold text-slate-900">
                  Thank you — brief updated!
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Your clarification answers were verified and applied to the project brief
                  automatically. No account or follow-up email required.
                </p>
              </div>
            </div>

            {finalDiff && finalAnalysis && (
              <div className="mt-6 space-y-4 border-t border-slate-100 pt-6">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-[#FAFAFA] p-4">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Ambiguity Risk
                    </span>
                    <span className="font-mono text-xl font-extrabold text-slate-700 tabular-nums">
                      {finalDiff.risk_before}
                    </span>
                    <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    <span className="font-mono text-xl font-extrabold text-teal-700 tabular-nums">
                      {finalDiff.risk_after}
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold tabular-nums ${
                      finalDiff.risk_delta <= 0
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                    {finalDiff.risk_delta > 0 ? '+' : ''}
                    {finalDiff.risk_delta} pts ({finalAnalysis.risk_level})
                  </span>
                </div>

                {finalDiff.resolved_items.length > 0 && (
                  <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                      Newly Confirmed ({finalDiff.resolved_items.length})
                    </p>
                    <ul className="mt-2 space-y-1.5 text-sm text-emerald-900">
                      {finalDiff.resolved_items.map((item, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {finalDiff.still_missing_items.length > 0 && (
                  <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-amber-800">
                      Still Open ({finalDiff.still_missing_items.length})
                    </p>
                    <ul className="mt-1.5 space-y-1 text-xs text-amber-900">
                      {finalDiff.still_missing_items.map((item, i) => (
                        <li key={i}>• {item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <div className="mt-7 flex items-center justify-end">
              <button
                type="button"
                onClick={onNavigateHome}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0F172A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Explore BriefReady
              </button>
            </div>
          </div>
        )}

        {!loading && !errorState && linkData && !isAlreadySubmitted && (
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Intro card */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-teal-800">
                  <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Client Clarification Form
                </span>
                {expiresLabel && (
                  <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    Expires {expiresLabel}
                  </span>
                )}
              </div>

              <h1 className="mt-4 font-display text-2xl font-extrabold text-[#0F172A] sm:text-3xl">
                Just {linkData.open_questions.length} quick{' '}
                {linkData.open_questions.length === 1 ? 'detail' : 'details'} to lock your brief
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Only open or unclear items are shown below. Answer what you know — no account or
                password needed. Submitting updates the team&rsquo;s project brief automatically.
              </p>

              <div className="mt-4 rounded-xl border border-slate-200/80 bg-[#FAFAFA] p-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Your Original Request
                </span>
                <p className="mt-1 text-sm leading-relaxed text-slate-800 whitespace-pre-wrap">
                  &ldquo;{linkData.original_message_excerpt}&rdquo;
                </p>
              </div>
            </div>

            {/* Only MISSING / UNCLEAR question cards */}
            <div className="space-y-4">
              {linkData.open_questions.map((q) => {
                const isMissing = q.status === 'MISSING';
                return (
                  <div
                    key={q.id}
                    className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-hairline sm:p-6"
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2">
                        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#0F172A] font-mono text-[11px] font-bold text-white tabular-nums">
                          {q.priority}
                        </span>
                        <span className="text-xs font-bold uppercase tracking-wide text-slate-700">
                          {q.category}
                        </span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                          isMissing
                            ? 'border-rose-200 bg-rose-50 text-rose-800'
                            : 'border-amber-200 bg-amber-50 text-amber-800'
                        }`}
                      >
                        {isMissing ? (
                          <XCircle className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        )}
                        {q.status}
                      </span>
                    </div>

                    <label
                      htmlFor={`ml-answer-${q.id}`}
                      className="block text-sm font-semibold leading-snug text-slate-900"
                    >
                      {q.question}
                    </label>

                    {q.current_quote && (
                      <p className="mt-1.5 text-xs text-amber-800">
                        Currently mentioned as:{' '}
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 font-medium">
                          &ldquo;{q.current_quote}&rdquo;
                        </span>
                      </p>
                    )}

                    <textarea
                      id={`ml-answer-${q.id}`}
                      name={`answer_${q.id}`}
                      rows={2}
                      maxLength={2000}
                      value={answers[q.id] || ''}
                      onChange={(e) =>
                        setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      placeholder="Write a concrete answer (e.g., dates, page count, dollar cap, who provides copy)..."
                      className="mt-3 w-full resize-y rounded-xl border border-slate-200/80 bg-[#FAFAFA] p-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                    />
                  </div>
                );
              })}
            </div>

            {submitError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
              >
                {submitError}
              </div>
            )}

            <div className="flex items-center justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0F172A] px-6 py-3 text-sm font-bold text-white shadow-card transition-all hover:bg-slate-800 disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Updating Brief...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4 text-teal-400" aria-hidden="true" />
                    Submit Answers &amp; Update Brief
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}

