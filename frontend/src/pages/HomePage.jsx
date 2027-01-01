import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Cpu,
  Flame,
  Gauge,
  Layers,
  Quote,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import Navbar from '../components/Navbar.jsx';
import Footer from '../components/Footer.jsx';
import { SAMPLE_TEMPLATES } from '../data/sampleTemplates.js';

const PILL_STYLES = {
  CONFIRMED: {
    wrap: 'border-emerald-200/80 bg-emerald-50 text-emerald-800',
    Icon: CheckCircle2,
    tag: 'Confirmed',
  },
  UNCLEAR: {
    wrap: 'border-amber-200/80 bg-amber-50 text-amber-800',
    Icon: AlertTriangle,
    tag: 'Unclear',
  },
  MISSING: {
    wrap: 'border-rose-200/80 bg-rose-50 text-rose-800',
    Icon: XCircle,
    tag: 'Missing',
  },
};

const WORKFLOW_STEPS = [
  {
    num: '01',
    title: 'Paste Raw Chat',
    desc: 'Drop any unstructured Slack DM, WhatsApp message, email thread, or rough founder note up to 10,000 characters.',
  },
  {
    num: '02',
    title: 'Audit Ambiguities',
    desc: 'Deterministic Pydantic guardrails verify every source quote verbatim, flag subjective buzzwords, and score scope creep risk (0–100).',
  },
  {
    num: '03',
    title: 'Export Brief & Questions',
    desc: 'Copy a grounded Markdown brief with [TO BE CONFIRMED] markers and ranked clarification questions—or stress-test with simulated client replies.',
  },
];

const BENTO_FEATURES = [
  {
    icon: Layers,
    accent: 'text-emerald-600 bg-emerald-50 border-emerald-200/70',
    title: 'Three-Status Classification',
    desc: 'Every extracted or mandatory project attribute is governed strictly as Confirmed, Unclear, or Missing—no vague gray zones.',
    span: 'md:col-span-2',
    visual: (
      <div className="mt-4 flex flex-wrap gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
          <CheckCircle2 className="h-3.5 w-3.5" /> Confirmed · Quote Verified
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
          <AlertTriangle className="h-3.5 w-3.5" /> Unclear · Needs Criteria
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-800">
          <XCircle className="h-3.5 w-3.5" /> Missing · Core Field
        </span>
      </div>
    ),
  },
  {
    icon: Gauge,
    accent: 'text-rose-600 bg-rose-50 border-rose-200/70',
    title: 'Deterministic Scope Creep Risk Meter',
    desc: 'Transparent weighted formula eliminates guesswork before you commit to a fixed price or timeline.',
    span: 'md:col-span-1',
    visual: (
      <div className="mt-4 rounded-xl border border-slate-200/80 bg-[#FAFAFA] px-3 py-2 font-mono text-[11px] text-slate-700">
        min(100, Missing×18 + Unclear×12 + Vague×5)
      </div>
    ),
  },
  {
    icon: Flame,
    accent: 'text-amber-600 bg-amber-50 border-amber-200/70',
    title: 'Live Ambiguity Heatmap',
    desc: 'Highlights subjective buzzwords inline with hover tooltips explaining exact schedule, UX, and budget risks.',
    span: 'md:col-span-1',
    visual: (
      <div className="mt-4 rounded-xl border border-slate-200/80 bg-[#FAFAFA] p-3 text-xs text-slate-700">
        Build a{' '}
        <span className="rounded bg-amber-100 px-1 py-0.5 font-semibold text-amber-900 border-b-2 border-amber-500">
          modern
        </span>{' '}
        website{' '}
        <span className="rounded bg-rose-100 px-1 py-0.5 font-semibold text-rose-900 border-b-2 border-rose-500">
          quickly
        </span>
        .
      </div>
    ),
  },
  {
    icon: Bot,
    accent: 'text-teal-700 bg-teal-50 border-teal-200/70',
    title: 'Client Persona Reply Simulator',
    desc: 'Test your generated follow-up questions against Indecisive Founder, Strict Budget, or Non-Tech personas and inspect live before/after risk diffs.',
    span: 'md:col-span-2',
    visual: (
      <div className="mt-4 flex items-center gap-3 rounded-xl border border-slate-200/80 bg-[#FAFAFA] px-3.5 py-2.5 text-xs">
        <span className="font-mono font-bold text-rose-600 tabular-nums">88</span>
        <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
        <span className="font-mono font-bold text-emerald-600 tabular-nums">22</span>
        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 tabular-nums">
          -66 pts risk
        </span>
        <span className="hidden text-slate-500 sm:inline">· Strict Budget Client reply</span>
      </div>
    ),
  },
  {
    icon: Cpu,
    accent: 'text-slate-900 bg-slate-100 border-slate-200/80',
    title: '100% Offline Local Privacy Mode',
    desc: 'Switch from free-tier cloud APIs (Groq / Gemini Flash) to local Ollama with one toggle so confidential client threads never leave your machine.',
    span: 'md:col-span-1',
    visual: (
      <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-slate-900 bg-[#0F172A] px-3 py-1 text-[11px] font-semibold text-white">
        <Cpu className="h-3 w-3 text-teal-400" /> Zero third-party egress
      </div>
    ),
  },
  {
    icon: Quote,
    accent: 'text-sky-700 bg-sky-50 border-sky-200/70',
    title: 'Zero-Hallucination Source Citations',
    desc: 'Every Confirmed and Unclear item must pass a verbatim substring check against the raw message. Fabricated budgets or dates are stripped automatically.',
    span: 'md:col-span-2',
    visual: (
      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 bg-[#FAFAFA] px-3.5 py-2.5 text-xs">
        <span className="rounded bg-rose-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-rose-800 line-through">
          $500 (hallucinated)
        </span>
        <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
        <span className="rounded bg-white border border-slate-200 px-2 py-0.5 font-semibold text-slate-700">
          Reset to MISSING · Audit warning logged
        </span>
      </div>
    ),
  },
];

/**
 * Conversion-grade B2B SaaS Home Landing Page inspired by Linear, Vercel, and Stripe.
 */
export default function HomePage({
  onLaunchWorkspace,
  onNavigateHome,
  privacyMode,
  onTogglePrivacy,
  healthStatus,
}) {
  const [previewIdx, setPreviewIdx] = useState(0);
  const activePreview = SAMPLE_TEMPLATES[previewIdx];

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#0F172A]">
      <Navbar
        onLaunchWorkspace={onLaunchWorkspace}
        onNavigateHome={onNavigateHome}
        privacyMode={privacyMode}
        onTogglePrivacy={onTogglePrivacy}
        healthStatus={healthStatus}
      />

      <main>
        {/* HERO SECTION */}
        <section className="br-hero-grid relative overflow-hidden border-b border-slate-200/70">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-white/90 via-white/50 to-transparent"
          />
          <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-12 lg:px-8">
            {/* Left Copy */}
            <div className="br-fade-up lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-slate-200/90 bg-white px-3 py-1 text-xs font-medium text-slate-700 shadow-hairline">
                <ShieldCheck className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                Zero-Hallucination Scope Validation · BR-SED-2027-V1.0
              </div>

              <h1 className="mt-6 font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-[#0F172A] sm:text-5xl lg:text-[54px]">
                Turn vague client messages into locked, reviewable project briefs.
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                Stop quoting fixed prices on five-word Slack messages. BriefReady parses informal
                requests into verified <span className="font-semibold text-emerald-700">Confirmed</span>,{' '}
                <span className="font-semibold text-amber-700">Unclear</span>, and{' '}
                <span className="font-semibold text-rose-700">Missing</span> buckets—backed by
                exact verbatim citations.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onLaunchWorkspace()}
                  className="group inline-flex items-center gap-2 rounded-xl bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white shadow-card transition-all hover:-translate-y-0.5 hover:bg-slate-800 hover:shadow-card-hover"
                >
                  Try Live Workspace
                  <ArrowRight
                    className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => onLaunchWorkspace('vague-website')}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200/90 bg-white px-5 py-3 text-sm font-semibold text-slate-800 shadow-hairline transition-all hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-card"
                >
                  <Sparkles className="h-4 w-4 text-teal-600" aria-hidden="true" />
                  See Sample Analysis
                </button>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Free &amp; Open-Source Stack
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Works Offline via Ollama
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Zero Fabricated Quotes
                </span>
              </div>
            </div>

            {/* Right Interactive Product Preview Card */}
            <div className="br-fade-up-delay lg:col-span-6">
              <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-elevated">
                {/* Mock window chrome */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-[#FAFAFA] px-4 py-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                    <span className="ml-2 font-mono text-[11px] text-slate-500">
                      briefready.app/workspace
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    {SAMPLE_TEMPLATES.slice(0, 3).map((tpl, i) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setPreviewIdx(i)}
                        className={`rounded-md px-2 py-1 text-[10px] font-semibold transition-colors ${
                          previewIdx === i
                            ? 'bg-[#0F172A] text-white'
                            : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900'
                        }`}
                      >
                        {tpl.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live preview body */}
                <div className="p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                        Raw {activePreview.channel}
                      </span>
                      <p className="mt-2 rounded-xl border border-slate-200/80 bg-[#FAFAFA] px-3.5 py-2.5 text-sm font-medium leading-relaxed text-slate-800">
                        &ldquo;{activePreview.text}&rdquo;
                      </p>
                    </div>

                    {/* Mini risk score badge */}
                    <div className="shrink-0 rounded-xl border border-rose-200/80 bg-rose-50 px-3 py-2 text-center">
                      <div className="font-mono text-2xl font-extrabold leading-none text-rose-700 tabular-nums">
                        {activePreview.expectedScore}
                      </div>
                      <div className="mt-1 text-[10px] font-bold uppercase tracking-wider text-rose-700">
                        {activePreview.expectedRisk} RISK
                      </div>
                    </div>
                  </div>

                  {/* Transforming status pills */}
                  <div className="mt-4 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <span className="h-px flex-1 bg-slate-200/80" />
                    <span>Validated Output</span>
                    <span className="h-px flex-1 bg-slate-200/80" />
                  </div>

                  <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {activePreview.previewPills.map((pill, i) => {
                      const st = PILL_STYLES[pill.status];
                      const Icon = st.Icon;
                      return (
                        <div
                          key={i}
                          className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs transition-transform hover:-translate-y-0.5 ${st.wrap}`}
                        >
                          <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <div className="min-w-0">
                            <div className="truncate font-semibold">{pill.label}</div>
                            <div className="truncate text-[10px] opacity-80">
                              {pill.quote ? `“${pill.quote}”` : 'Not stated — flagged'}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5">
                    <span className="text-[11px] text-slate-500">
                      100% deterministic schema &amp; substring quote check
                    </span>
                    <button
                      type="button"
                      onClick={() => onLaunchWorkspace(activePreview.id)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F172A] transition-colors hover:text-teal-700"
                    >
                      Open in workspace <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* PROBLEM VS CLARITY COMPARISON STRIP */}
        <section className="border-b border-slate-200/70 bg-white py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-bold uppercase tracking-widest text-teal-600">
                Why Teams Switch
              </p>
              <h2 className="mt-2 text-balance font-display text-3xl font-extrabold text-[#0F172A] sm:text-4xl">
                Replace guesswork with auditable scope.
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
              {/* Old Way */}
              <div className="rounded-2xl border border-rose-200/70 bg-rose-50/30 p-7">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-100/80 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-rose-800">
                  <XCircle className="h-3.5 w-3.5" /> The Old Way
                </span>
                <h3 className="mt-4 font-display text-xl font-bold text-slate-900">
                  Assumptions, endless revisions &amp; unpaid rework
                </h3>
                <ul className="mt-4 space-y-3 text-sm text-slate-700">
                  {[
                    'Quoting fixed prices before knowing page count, features, or deadline.',
                    'Interpreting “modern” and “simple” differently across design and dev.',
                    'Generic AI summarizers silently inventing unstated budgets or dates.',
                    'Chasing missing copywriting and logos two days before launch.',
                  ].map((line, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* BriefReady Way */}
              <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/30 p-7 shadow-hairline">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-100/80 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5" /> The BriefReady Way
                </span>
                <h3 className="mt-4 font-display text-xl font-bold text-slate-900">
                  Verified scope backed by verbatim client quotes
                </h3>
                <ul className="mt-4 space-y-3 text-sm text-slate-700">
                  {[
                    'Every Confirmed requirement links to an exact substring from the client.',
                    'Subjective buzzwords trigger inline heatmaps and risk explanations.',
                    'Omitted core categories are deterministically injected as MISSING.',
                    'Copy-ready brief and ranked follow-up questions exported in 1 click.',
                  ].map((line, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* BENTO-GRID FEATURE SHOWCASE */}
        <section id="features" className="border-b border-slate-200/70 py-16 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-widest text-teal-600">
                Engineered Guardrails
              </p>
              <h2 className="mt-2 font-display text-3xl font-extrabold text-[#0F172A] sm:text-4xl">
                Built like infrastructure, designed for clarity.
              </h2>
              <p className="mt-3 text-base text-slate-600">
                AI interprets natural language. Deterministic validation rules and human review
                prevent assumptions from becoming facts.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-3">
              {BENTO_FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <article
                    key={feat.title}
                    className={`group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-hairline transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-card-hover ${feat.span}`}
                  >
                    <div>
                      <span
                        className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border ${feat.accent}`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <h3 className="mt-4 font-display text-lg font-bold text-slate-900">
                        {feat.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-slate-600">{feat.desc}</p>
                    </div>
                    {feat.visual}
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 3-STEP WORKFLOW */}
        <section id="how-it-works" className="border-b border-slate-200/70 bg-white py-16 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-bold uppercase tracking-widest text-teal-600">
                How It Works
              </p>
              <h2 className="mt-2 font-display text-3xl font-extrabold text-[#0F172A] sm:text-4xl">
                From messy chat to review-ready brief in 3 seconds.
              </h2>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
              {WORKFLOW_STEPS.map((step) => (
                <div
                  key={step.num}
                  className="relative rounded-2xl border border-slate-200/80 bg-[#FAFAFA] p-6"
                >
                  <span className="font-mono text-xs font-bold text-teal-700">{step.num}</span>
                  <h3 className="mt-3 font-display text-lg font-bold text-slate-900">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{step.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* LIVE DEMO SCENARIO LAUNCHER */}
        <section id="live-demo" className="py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-teal-600">
                  Interactive Sandbox
                </p>
                <h2 className="mt-2 font-display text-3xl font-extrabold text-[#0F172A]">
                  Try a realistic client scenario in 1 click.
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onLaunchWorkspace()}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 transition-colors hover:text-[#0F172A]"
              >
                Or paste your own message <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {SAMPLE_TEMPLATES.map((tpl) => {
                const isLow = tpl.expectedRisk === 'LOW';
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onLaunchWorkspace(tpl.id)}
                    className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 text-left shadow-hairline transition-all hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-card-hover"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                          {tpl.channel}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tabular-nums ${
                            isLow
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {tpl.expectedScore} · {tpl.expectedRisk}
                        </span>
                      </div>
                      <h3 className="mt-3 font-display text-sm font-bold text-slate-900">
                        {tpl.title}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{tpl.summary}</p>
                    </div>
                    <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#0F172A] group-hover:text-teal-700">
                      Run analysis
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* BOTTOM OBSIDIAN CTA BANNER */}
        <section className="px-4 pb-20 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl overflow-hidden rounded-3xl border border-slate-800 bg-[#0F172A] px-6 py-14 text-center shadow-elevated sm:px-12">
            <h2 className="mx-auto max-w-2xl text-balance font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              Lock the scope before you send the quote.
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Run BriefReady locally or with free-tier Groq &amp; Gemini keys. Zero sign-ups, zero
              hallucinated requirements, zero paid dependencies.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onLaunchWorkspace('vague-website')}
                className="group inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-[#0F172A] transition-all hover:-translate-y-0.5 hover:bg-slate-100"
              >
                Launch Workspace Now
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>
          </div>
        </section>
      </main>

      <Footer
        onLaunchWorkspace={onLaunchWorkspace}
        onNavigateHome={onNavigateHome}
        healthStatus={healthStatus}
      />
    </div>
  );
}

