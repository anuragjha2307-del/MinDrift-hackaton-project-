import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Cloud,
  Cpu,
  Loader2,
  ShieldCheck,
  Sparkles,
  Timer,
  Wand2,
} from 'lucide-react';
import { BriefReadyLogo } from '../components/Navbar.jsx';
import AmbiguityHeatmap from '../components/AmbiguityHeatmap.jsx';
import RiskMeter from '../components/RiskMeter.jsx';
import StatusBoard from '../components/StatusBoard.jsx';
import BriefEditor from '../components/BriefEditor.jsx';
import { SAMPLE_TEMPLATES } from '../data/sampleTemplates.js';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

/**
 * Interactive BriefReady SaaS Workspace with breadcrumb header,
 * sample preset switcher pills, Cloud/Local Privacy Mode toggle,
 * and full ambiguity analysis tooling.
 */
export default function WorkspacePage({
  onBackHome,
  privacyMode,
  onSetPrivacyMode,
  healthStatus,
  initialTemplateId = null,
  onTemplateConsumed,
}) {
  const defaultTemplate =
    SAMPLE_TEMPLATES.find((t) => t.id === initialTemplateId) || SAMPLE_TEMPLATES[0];

  const [rawMessage, setRawMessage] = useState(defaultTemplate.text);
  const [activePresetId, setActivePresetId] = useState(defaultTemplate.id);
  const [analysis, setAnalysis] = useState(null);
  const [analyzedMessage, setAnalyzedMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [errorBanner, setErrorBanner] = useState(null);
  const [latencyMs, setLatencyMs] = useState(null);
  const [showWarnings, setShowWarnings] = useState(false);

  const runAnalysis = useCallback(
    async (messageOverride = null) => {
      const messageToAnalyze = messageOverride ?? rawMessage;
      setErrorBanner(null);
      setLoading(true);
      const start = performance.now();

      try {
        const response = await fetch(`${API_BASE}/api/v1/analyze`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            raw_message: messageToAnalyze,
            mode: privacyMode,
          }),
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          const msg =
            data?.message ||
            data?.detail?.message ||
            `Request failed with status ${response.status}.`;
          const guidance =
            data?.guidance ||
            'Enter a clear project request with at least one sentence describing what you need.';
          setErrorBanner({ message: msg, guidance, status: response.status });
          setAnalysis(null);
          setAnalyzedMessage('');
          setLatencyMs(null);
          return;
        }

        setAnalysis(data);
        setAnalyzedMessage(messageToAnalyze.trim());
        setLatencyMs(Math.round(performance.now() - start));
        setShowWarnings(false);
      } catch {
        setErrorBanner({
          message: 'Could not reach the BriefReady FastAPI backend.',
          guidance:
            'Start the backend with: uvicorn app.main:app --reload --port 8000 inside backend/.',
          status: 0,
        });
      } finally {
        setLoading(false);
      }
    },
    [rawMessage, privacyMode]
  );

  // Auto-run analysis when navigating directly from a HomePage scenario card
  useEffect(() => {
    if (initialTemplateId) {
      const tpl = SAMPLE_TEMPLATES.find((t) => t.id === initialTemplateId);
      if (tpl) {
        setRawMessage(tpl.text);
        setActivePresetId(tpl.id);
        runAnalysis(tpl.text);
      }
      onTemplateConsumed?.();
    }
  }, [initialTemplateId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSimulateReply = async (persona) => {
    setSimulating(true);
    try {
      const response = await fetch(`${API_BASE}/api/v1/simulate-reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          original_message: analyzedMessage || rawMessage,
          persona,
          questions: (analysis?.follow_up_questions || []).map((q) => ({
            id: q.id,
            priority: q.priority,
            category: q.category,
            question: q.question,
          })),
          previous_analysis: analysis,
          mode: privacyMode,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data?.message || data?.detail?.message || 'Simulation failed.');
      }
      return data;
    } finally {
      setSimulating(false);
    }
  };

  const handleApplySimulation = (simResult) => {
    setRawMessage(simResult.combined_message);
    setAnalyzedMessage(simResult.combined_message);
    setAnalysis(simResult.updated_analysis);
    setActivePresetId(null);
  };

  const handleCreateMagicLink = async () => {
    const response = await fetch(`${API_BASE}/api/v1/magic-links`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        original_message: analyzedMessage || rawMessage,
        analysis,
        mode: privacyMode,
        expires_in_hours: 168,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.detail?.message || data?.message || 'Failed to create magic link.');
    }
    return data;
  };

  const handleCheckMagicLink = async (token) => {
    const response = await fetch(`${API_BASE}/api/v1/magic-links/${encodeURIComponent(token)}`);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.detail?.message || data?.message || 'Failed to check magic link.');
    }
    return data;
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#0F172A]">
      {/* Sticky SaaS App Shell Topbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          {/* Breadcrumb navigation */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Home
            </button>
            <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
              /
            </span>
            <div className="hidden items-center gap-2.5 sm:flex">
              <BriefReadyLogo />
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                Workspace
              </span>
            </div>
          </div>

          {/* Right controls */}
          <div className="flex items-center gap-3">
            <div
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold md:inline-flex ${
                healthStatus === 'ok'
                  ? 'border-emerald-200/80 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-slate-100 text-slate-600'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  healthStatus === 'ok' ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
              {healthStatus === 'ok' ? 'API Connected' : 'API Offline'}
            </div>

            {/* Cloud vs Local Privacy Mode Toggle */}
            <div
              role="group"
              aria-label="Inference privacy mode"
              className="inline-flex items-center rounded-xl border border-slate-200/80 bg-slate-100 p-1"
            >
              <button
                type="button"
                onClick={() => onSetPrivacyMode('cloud')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                  privacyMode === 'cloud'
                    ? 'bg-white text-slate-900 shadow-hairline'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Cloud className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                Cloud Free
              </button>
              <button
                type="button"
                onClick={() => onSetPrivacyMode('local')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                  privacyMode === 'local'
                    ? 'bg-[#0F172A] text-white shadow-hairline'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                Local Privacy
              </button>
            </div>
          </div>
        </div>

        {/* Sample Preset Switcher Strip */}
        <div className="border-t border-slate-100 bg-[#FAFAFA]/90">
          <div className="mx-auto flex max-w-7xl items-center gap-2 overflow-x-auto px-4 py-2 sm:px-6 lg:px-8">
            <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Presets:
            </span>
            {SAMPLE_TEMPLATES.map((tpl) => {
              const active = activePresetId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setRawMessage(tpl.text);
                    setActivePresetId(tpl.id);
                    runAnalysis(tpl.text);
                  }}
                  className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-semibold transition-all ${
                    active
                      ? 'border-[#0F172A] bg-[#0F172A] text-white'
                      : 'border-slate-200/80 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                  }`}
                >
                  {tpl.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Privacy Mode Notice */}
        {privacyMode === 'local' && (
          <div className="mb-5 flex items-center gap-2.5 rounded-xl border border-slate-800 bg-[#0F172A] px-4 py-2.5 text-xs text-slate-200">
            <Cpu className="h-4 w-4 shrink-0 text-teal-400" aria-hidden="true" />
            <span>
              <strong className="font-semibold text-white">Local Privacy Mode active:</strong> No
              client text leaves your machine. Routes exclusively to local Ollama (fallback
              deterministic parser if Ollama is offline).
            </span>
          </div>
        )}

        {/* Validation / Network Error Banner */}
        {errorBanner && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
            <div>
              <p className="font-bold">
                {errorBanner.status
                  ? `Validation Error (HTTP ${errorBanner.status})`
                  : 'Connection Error'}
                : {errorBanner.message}
              </p>
              <p className="mt-0.5 text-xs text-rose-800">{errorBanner.guidance}</p>
            </div>
          </div>
        )}

        {/* Split-Pane SaaS Workspace */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Pane: Input, Risk Meter, Ambiguity Heatmap */}
          <div className="space-y-5 lg:col-span-5">
            <section
              aria-label="Raw Client Request Input"
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="raw-request-input"
                  className="font-display text-sm font-bold text-slate-900"
                >
                  Client Project Request
                </label>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  {rawMessage.length.toLocaleString()} / 10,000
                </span>
              </div>

              <textarea
                id="raw-request-input"
                name="raw_message"
                value={rawMessage}
                onChange={(e) => {
                  setRawMessage(e.target.value);
                  setActivePresetId(null);
                }}
                rows={5}
                maxLength={10000}
                placeholder='Paste a client email, Slack DM, or rough note (e.g., "Build a modern website quickly.")'
                className="w-full resize-y rounded-xl border border-slate-200/80 bg-[#FAFAFA] p-3.5 text-sm leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />

              <div className="mt-4 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => runAnalysis()}
                  disabled={loading}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 py-2.5 text-sm font-semibold text-white shadow-hairline transition-all hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Analyzing &amp; Validating...
                    </>
                  ) : (
                    <>
                      <Wand2 className="h-4 w-4 text-teal-400" aria-hidden="true" />
                      Analyze Request
                    </>
                  )}
                </button>
              </div>

              {analysis && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                    Engine:{' '}
                    <strong className="font-mono font-semibold text-slate-700">
                      {analysis.provider_used}
                    </strong>
                  </span>
                  {latencyMs !== null && (
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Timer className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      {latencyMs} ms
                    </span>
                  )}
                </div>
              )}
            </section>

            <RiskMeter
              score={analysis?.risk_score ?? 0}
              level={analysis?.risk_level ?? 'LOW'}
              breakdown={analysis?.risk_breakdown ?? null}
              hasAnalysis={Boolean(analysis)}
            />

            <AmbiguityHeatmap
              rawMessage={analysis ? analyzedMessage : rawMessage}
              modifiers={analysis?.vague_modifiers ?? []}
              hasAnalysis={Boolean(analysis)}
            />
          </div>

          {/* Right Pane: Audit Guardrails, Status Board, Brief Studio */}
          <div className="space-y-5 lg:col-span-7">
            {analysis?.validation_warnings?.length > 0 && (
              <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
                <button
                  type="button"
                  onClick={() => setShowWarnings((prev) => !prev)}
                  className="flex w-full items-center justify-between gap-2 text-left font-bold"
                >
                  <span className="inline-flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-amber-700" aria-hidden="true" />
                    Deterministic Guardrails Applied ({analysis.validation_warnings.length}{' '}
                    {analysis.validation_warnings.length === 1 ? 'note' : 'notes'})
                  </span>
                  <span className="text-[11px] font-semibold underline">
                    {showWarnings ? 'Hide details' : 'Show details'}
                  </span>
                </button>
                {showWarnings && (
                  <ul className="mt-2 space-y-1 border-t border-amber-200/80 pt-2 text-[11px] leading-relaxed text-amber-900/90">
                    {analysis.validation_warnings.map((w, idx) => (
                      <li key={idx}>• {w}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {!analysis ? (
              <div className="flex min-h-[28rem] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-hairline">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200/80 bg-[#FAFAFA] text-[#0F172A]">
                  <ShieldCheck className="h-7 w-7 text-teal-600" aria-hidden="true" />
                </div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Ready to Audit Your Client Request
                </h2>
                <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-500">
                  Click <strong className="font-semibold text-slate-700">Analyze Request</strong> or
                  choose any preset pill above to verify source quotes, detect vague buzzwords, and
                  calculate the Scope Creep Risk Score.
                </p>
                <button
                  type="button"
                  onClick={() => runAnalysis()}
                  disabled={loading}
                  className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#0F172A] px-5 py-2.5 text-sm font-semibold text-white shadow-hairline transition-all hover:bg-slate-800"
                >
                  <Wand2 className="h-4 w-4 text-teal-400" aria-hidden="true" />
                  Run Sample Analysis
                </button>
              </div>
            ) : (
              <>
                <StatusBoard items={analysis.items} />
                <BriefEditor
                  analysis={analysis}
                  onSimulateReply={handleSimulateReply}
                  onApplySimulation={handleApplySimulation}
                  onCreateMagicLink={handleCreateMagicLink}
                  onCheckMagicLink={handleCheckMagicLink}
                  simulating={simulating}
                />
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

