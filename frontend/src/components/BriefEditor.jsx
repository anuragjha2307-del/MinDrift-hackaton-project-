import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bot,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  HelpCircle,
  Link2,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';

const PERSONAS = [
  {
    id: 'indecisive_founder',
    label: 'Indecisive Founder',
    subtitle: 'Visionary, adds tentative preferences, leaves a few items open',
  },
  {
    id: 'strict_budget',
    label: 'Strict Budget Client',
    subtitle: 'Locks budget cap, MVP scope, deadline, and asset ownership cleanly',
  },
  {
    id: 'non_tech_stakeholder',
    label: 'Non-Tech Stakeholder',
    subtitle: 'Explains plain-English business goals and defers technical choices',
  },
];

/**
 * Pure React safe Markdown preview renderer (zero dangerouslySetInnerHTML).
 */
function MarkdownPreview({ markdown = '' }) {
  const lines = markdown.split('\n');

  const renderInline = (text) => {
    const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|\[TO BE CONFIRMED\])/g);
    return parts.map((part, i) => {
      if (part === '[TO BE CONFIRMED]') {
        return (
          <span
            key={i}
            className="mx-0.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-900"
          >
            [TO BE CONFIRMED]
          </span>
        );
      }
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={i} className="font-semibold text-slate-900">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
        return (
          <em key={i} className="italic text-slate-500">
            {part.slice(1, -1)}
          </em>
        );
      }
      return <React.Fragment key={i}>{part}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-slate-700">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-2" />;
        if (line.startsWith('### ')) {
          return (
            <h4 key={idx} className="pt-2 text-xs font-bold uppercase tracking-wider text-teal-700">
              {line.slice(4)}
            </h4>
          );
        }
        if (line.startsWith('## ')) {
          return (
            <h3
              key={idx}
              className="border-b border-slate-200 pb-1.5 font-display text-base font-bold text-slate-900"
            >
              {line.slice(3)}
            </h3>
          );
        }
        if (line.startsWith('- [x] ')) {
          return (
            <div
              key={idx}
              className="flex items-start gap-2 rounded-lg border border-emerald-100 bg-emerald-50/60 px-2.5 py-1.5"
            >
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>{renderInline(line.slice(6))}</span>
            </div>
          );
        }
        if (line.startsWith('- [ ] ')) {
          return (
            <div
              key={idx}
              className="flex items-start gap-2 rounded-lg border border-amber-100 bg-amber-50/50 px-2.5 py-1.5"
            >
              <span className="mt-1 h-3.5 w-3.5 shrink-0 rounded border border-amber-400 bg-white" />
              <span>{renderInline(line.slice(6))}</span>
            </div>
          );
        }
        if (line.startsWith('- ')) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-2">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
              <span>{renderInline(line.slice(2))}</span>
            </div>
          );
        }
        if (/^\d+\.\s/.test(line)) {
          const match = line.match(/^(\d+\.)\s(.*)$/);
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="font-mono text-xs font-bold text-teal-700">{match[1]}</span>
              <span>{renderInline(match[2])}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInline(line)}</p>;
      })}
    </div>
  );
}

/**
 * BriefEditor provides split-tab editing (Editable Brief / Follow-Up Questions / Checklist Preview),
 * 1-click copy actions, and the Client Persona Simulator modal with live diff updates.
 */
export default function BriefEditor({
  analysis,
  onSimulateReply,
  onApplySimulation,
  onCreateMagicLink,
  onCheckMagicLink,
  simulating = false,
}) {
  const [draft, setDraft] = useState(analysis?.draft_brief_markdown || '');
  const [activeTab, setActiveTab] = useState('edit'); // 'edit' | 'questions' | 'preview'
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [copiedQuestions, setCopiedQuestions] = useState(false);
  const [copiedQuestionId, setCopiedQuestionId] = useState(null);
  const [selectedPersona, setSelectedPersona] = useState('strict_budget');
  const [simResult, setSimResult] = useState(null);
  const [simError, setSimError] = useState('');
  const [magicLink, setMagicLink] = useState(null);
  const [magicLoading, setMagicLoading] = useState(false);
  const [magicError, setMagicError] = useState('');
  const [copiedMagicUrl, setCopiedMagicUrl] = useState(false);
  const dialogRef = useRef(null);
  const magicDialogRef = useRef(null);

  useEffect(() => {
    setDraft(analysis?.draft_brief_markdown || '');
  }, [analysis?.request_id, analysis?.draft_brief_markdown]);

  const questions = analysis?.follow_up_questions || [];

  const copyText = async (text, onDone) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    onDone();
  };

  const handleCopyBrief = () => {
    copyText(draft, () => {
      setCopiedBrief(true);
      setTimeout(() => setCopiedBrief(false), 1800);
    });
  };

  const handleCopyQuestions = () => {
    const formatted =
      questions.length > 0
        ? [
            'Hi — thanks for sending over the project request! To make sure we quote accurately and avoid surprises, could you confirm:',
            '',
            ...questions.map((q) => `${q.priority}. [${q.category}] ${q.question}`),
          ].join('\n')
        : 'All core scope fields are confirmed — no follow-up questions required.';
    copyText(formatted, () => {
      setCopiedQuestions(true);
      setTimeout(() => setCopiedQuestions(false), 1800);
    });
  };

  const handleCopySingleQuestion = (q) => {
    copyText(`[${q.category}] ${q.question}`, () => {
      setCopiedQuestionId(q.id);
      setTimeout(() => setCopiedQuestionId(null), 1500);
    });
  };

  const openModal = () => {
    setSimError('');
    setSimResult(null);
    dialogRef.current?.showModal();
  };

  const closeModal = () => {
    dialogRef.current?.close();
  };

  const runSimulation = async () => {
    setSimError('');
    try {
      const res = await onSimulateReply(selectedPersona);
      setSimResult(res);
    } catch (err) {
      setSimError(err.message || 'Failed to simulate client reply.');
    }
  };

  const applyAndClose = () => {
    if (simResult) {
      onApplySimulation(simResult);
      closeModal();
    }
  };

  const fullMagicUrl = magicLink
    ? `${window.location.origin}/${magicLink.share_path}`
    : '';

  const openMagicModal = async () => {
    setMagicError('');
    magicDialogRef.current?.showModal();
    if (!magicLink || magicLink.analysisId !== analysis?.request_id) {
      setMagicLoading(true);
      try {
        const res = await onCreateMagicLink();
        setMagicLink({ ...res, analysisId: analysis?.request_id });
      } catch (err) {
        setMagicError(err.message || 'Could not generate a client magic link.');
      } finally {
        setMagicLoading(false);
      }
    }
  };

  const closeMagicModal = () => {
    magicDialogRef.current?.close();
  };

  const handleCopyMagicUrl = () => {
    if (!fullMagicUrl) return;
    copyText(fullMagicUrl, () => {
      setCopiedMagicUrl(true);
      setTimeout(() => setCopiedMagicUrl(false), 1800);
    });
  };

  const handleCheckMagicStatus = async () => {
    if (!magicLink?.token) return;
    setMagicLoading(true);
    setMagicError('');
    try {
      const detail = await onCheckMagicLink(magicLink.token);
      setMagicLink((prev) => ({ ...prev, ...detail }));
    } catch (err) {
      setMagicError(err.message || 'Could not check magic link status.');
    } finally {
      setMagicLoading(false);
    }
  };

  const applyMagicLinkUpdate = () => {
    if (magicLink?.updated_analysis) {
      onApplySimulation({
        combined_message: magicLink.combined_message || '',
        updated_analysis: magicLink.updated_analysis,
      });
      closeMagicModal();
    }
  };

  return (
    <section
      aria-label="Editable Brief and Follow-up Questions"
      className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card"
    >
      {/* Header & 1-click actions */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F172A] text-white">
            <FileText className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">
              Brief Studio &amp; Clarification Questions
            </h2>
            <p className="text-xs text-slate-500">
              Confirmed facts only — open items explicitly marked [TO BE CONFIRMED]
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyBrief}
            disabled={!draft}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {copiedBrief ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                Copied Brief
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy Brief
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleCopyQuestions}
            disabled={!analysis}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {copiedQuestions ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                Copied Questions
              </>
            ) : (
              <>
                <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                Copy Questions
              </>
            )}
          </button>

          <button
            type="button"
            onClick={openMagicModal}
            disabled={!analysis || questions.length === 0}
            title={
              questions.length === 0
                ? 'No open questions left — magic link not needed'
                : 'Generate a temporary zero-login link for your client to fill only missing fields'
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 transition-colors hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            Share Magic Link
          </button>

          <button
            type="button"
            onClick={openModal}
            disabled={!analysis}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white shadow-hairline transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5 text-teal-400" aria-hidden="true" />
            Simulate Client Reply
          </button>
        </div>
      </div>

      {/* Split-tab bar */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Brief workspace views"
          className="inline-flex rounded-xl border border-slate-200/80 bg-slate-100/80 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'edit'}
            onClick={() => setActiveTab('edit')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
              activeTab === 'edit'
                ? 'bg-white text-slate-900 shadow-hairline'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
            Editable Brief
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'questions'}
            onClick={() => setActiveTab('questions')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
              activeTab === 'questions'
                ? 'bg-white text-slate-900 shadow-hairline'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Follow-Up Questions
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                questions.length > 0
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {questions.length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'preview'}
            onClick={() => setActiveTab('preview')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
              activeTab === 'preview'
                ? 'bg-white text-slate-900 shadow-hairline'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            Preview Checklist
          </button>
        </div>

        <span className="text-[11px] font-medium text-slate-400">
          {questions.length} open {questions.length === 1 ? 'question' : 'questions'}
        </span>
      </div>

      {/* Tab Content */}
      {activeTab === 'edit' && (
        <textarea
          id="brief-markdown-editor"
          name="brief_markdown"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={13}
          aria-label="Editable Markdown project brief"
          className="w-full resize-y rounded-xl border border-slate-200/80 bg-[#FAFAFA] p-4 font-mono text-xs leading-6 text-slate-800 focus:border-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/10"
        />
      )}

      {activeTab === 'questions' && (
        <div className="min-h-[16rem] space-y-2.5">
          {questions.length === 0 ? (
            <div className="flex min-h-[14rem] flex-col items-center justify-center rounded-xl border border-emerald-200/80 bg-emerald-50/50 px-6 py-10 text-center">
              <span className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <Check className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="text-sm font-bold text-emerald-900">
                Zero Critical Follow-Up Questions
              </p>
              <p className="mt-1 max-w-sm text-xs text-emerald-700">
                All 5 mandatory core project fields are confirmed with verbatim quotes. You are
                ready to quote and begin execution.
              </p>
            </div>
          ) : (
            questions.map((q) => (
              <div
                key={q.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-slate-200/80 bg-[#FAFAFA] p-3.5 transition-colors hover:border-slate-300 hover:bg-white"
              >
                <div className="flex items-start gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#0F172A] font-mono text-[11px] font-bold text-white tabular-nums">
                    {q.priority}
                  </span>
                  <div>
                    <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                      {q.category}
                    </span>
                    <p className="mt-1 text-sm leading-snug text-slate-800">{q.question}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopySingleQuestion(q)}
                  aria-label={`Copy question ${q.priority}`}
                  className="shrink-0 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                >
                  {copiedQuestionId === q.id ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700">
                      <Check className="h-3 w-3" /> Copied
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1">
                      <Copy className="h-3 w-3" /> Copy
                    </span>
                  )}
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'preview' && (
        <div className="min-h-[16rem] rounded-xl border border-slate-200/80 bg-[#FAFAFA] p-4">
          <MarkdownPreview markdown={draft} />
        </div>
      )}

      {/* Native <dialog> Client Persona Simulator Modal */}
      <dialog
        ref={dialogRef}
        className="br-modal"
        aria-labelledby="sim-modal-title"
        onClick={(e) => {
          if (e.target === dialogRef.current) closeModal();
        }}
      >
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-elevated">
          <div className="flex items-start justify-between gap-4 border-b border-slate-800 bg-[#0F172A] px-6 py-4 text-white">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/20 text-teal-300">
                <Bot className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h3 id="sim-modal-title" className="font-display text-base font-bold">
                  Client Persona Simulator
                </h3>
                <p className="text-xs text-slate-300">
                  Stress-test your follow-up questions and preview the live before/after brief diff
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={closeModal}
              aria-label="Close simulator modal"
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="max-h-[75vh] space-y-4 overflow-y-auto p-6">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                1. Choose a Client Persona
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {PERSONAS.map((p) => {
                  const selected = selectedPersona === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedPersona(p.id)}
                      className={`rounded-xl border p-3.5 text-left transition-all ${
                        selected
                          ? 'border-[#0F172A] bg-slate-50 ring-2 ring-slate-900/10'
                          : 'border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-900">{p.label}</div>
                      <p className="mt-1 text-[11px] leading-snug text-slate-600">{p.subtitle}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={runSimulation}
                disabled={simulating}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-bold text-white shadow-hairline transition-colors hover:bg-slate-800 disabled:opacity-60"
              >
                {simulating ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Generating Reply &amp; Re-Analyzing...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5 text-teal-400" aria-hidden="true" />
                    Generate Simulated Reply
                  </>
                )}
              </button>
            </div>

            {simError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                {simError}
              </div>
            )}

            {simResult && (
              <div className="space-y-4 border-t border-slate-200/80 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-[#FAFAFA] p-4">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Risk Diff
                    </span>
                    <span className="font-mono text-lg font-extrabold text-slate-700 tabular-nums">
                      {simResult.diff.risk_before}
                    </span>
                    <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    <span className="font-mono text-lg font-extrabold text-teal-700 tabular-nums">
                      {simResult.diff.risk_after}
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
                      simResult.diff.risk_delta <= 0
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {simResult.diff.risk_delta <= 0 ? (
                      <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {simResult.diff.risk_delta > 0 ? '+' : ''}
                    {simResult.diff.risk_delta} pts
                  </span>
                </div>

                <div>
                  <p className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                    <UserCheck className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                    Simulated Reply — {simResult.persona_label}
                  </p>
                  <blockquote className="rounded-xl border border-teal-200 bg-teal-50/40 p-4 text-xs leading-6 text-slate-800 whitespace-pre-wrap">
                    {simResult.simulated_reply}
                  </blockquote>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                      Newly Confirmed ({simResult.diff.resolved_items.length})
                    </div>
                    {simResult.diff.resolved_items.length > 0 ? (
                      <ul className="mt-1.5 space-y-1 text-xs text-emerald-900">
                        {simResult.diff.resolved_items.map((item, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 text-xs italic text-emerald-700/70">
                        None newly confirmed.
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-amber-800">
                      Still Missing ({simResult.diff.still_missing_items.length})
                    </div>
                    {simResult.diff.still_missing_items.length > 0 ? (
                      <ul className="mt-1.5 space-y-1 text-xs text-amber-900">
                        {simResult.diff.still_missing_items.map((item, i) => (
                          <li key={i}>• {item}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 text-xs font-medium text-emerald-700">
                        All core fields resolved!
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-slate-200/80 pt-3">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Keep Current Brief
                  </button>
                  <button
                    type="button"
                    onClick={applyAndClose}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    <Check className="h-3.5 w-3.5 text-teal-400" aria-hidden="true" />
                    Apply Updated Brief to Workspace
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </dialog>

      {/* Native <dialog> FR-10 Zero-Login Client Magic Link Modal */}
      <dialog
        ref={magicDialogRef}
        className="br-modal"
        aria-labelledby="magic-modal-title"
        onClick={(e) => {
          if (e.target === magicDialogRef.current) closeMagicModal();
        }}
      >
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-elevated">
          <div className="flex items-start justify-between gap-4 border-b border-slate-800 bg-[#0F172A] px-6 py-4 text-white">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/20 text-teal-300">
                <Link2 className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h3 id="magic-modal-title" className="font-display text-base font-bold">
                  Zero-Login Client Magic Link
                </h3>
                <p className="text-xs text-slate-300">
                  Temporary read/answer URL exposing only missing &amp; unclear fields (FR-10)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={closeMagicModal}
              aria-label="Close magic link modal"
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-4 p-6">
            {magicLoading && !magicLink && (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-600">
                <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
                Creating secure clarification link...
              </div>
            )}

            {magicError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                {magicError}
              </div>
            )}

            {magicLink && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${
                      magicLink.status === 'SUBMITTED'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-amber-200 bg-amber-50 text-amber-800'
                    }`}
                  >
                    {magicLink.status === 'SUBMITTED'
                      ? 'Client Reply Received'
                      : 'Waiting for Client Response'}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Expires{' '}
                    {new Date(magicLink.expires_at).toLocaleString(undefined, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </span>
                </div>

                <div>
                  <label
                    htmlFor="magic-link-url"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Shareable URL (no client login required)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      id="magic-link-url"
                      name="magic_link_url"
                      readOnly
                      value={fullMagicUrl}
                      className="min-w-0 flex-1 rounded-xl border border-slate-200/80 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-slate-800"
                    />
                    <button
                      type="button"
                      onClick={handleCopyMagicUrl}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      {copiedMagicUrl ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" /> Copy Link
                        </>
                      )}
                    </button>
                    <a
                      href={magicLink.share_path}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Open
                    </a>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-[#FAFAFA] p-3.5">
                  <span className="text-xs text-slate-600">
                    Exposes <strong className="font-semibold text-slate-900">{magicLink.open_questions?.length || 0}</strong>{' '}
                    open items only. Check anytime for submitted updates.
                  </span>
                  <button
                    type="button"
                    onClick={handleCheckMagicStatus}
                    disabled={magicLoading}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${magicLoading ? 'animate-spin' : ''}`} />
                    Check for Reply
                  </button>
                </div>

                {magicLink.status === 'SUBMITTED' && magicLink.diff && (
                  <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-emerald-900">
                        Risk Score Updated: {magicLink.diff.risk_before} → {magicLink.diff.risk_after}
                      </span>
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 tabular-nums">
                        {magicLink.diff.risk_delta > 0 ? '+' : ''}
                        {magicLink.diff.risk_delta} pts
                      </span>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={applyMagicLinkUpdate}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
                      >
                        <Check className="h-3.5 w-3.5 text-teal-400" />
                        Apply Client Reply to Brief
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </dialog>
    </section>
  );
}
