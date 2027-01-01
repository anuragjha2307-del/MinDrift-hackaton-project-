import React from 'react';
import { BriefReadyLogo } from './Navbar.jsx';

const TEAM_MINDRIFT = [
  { name: 'Anurag Jha', role: 'Product Lead & Architect' },
  { name: 'Mohit Kumar Baghel', role: 'Frontend & UX Engineer' },
  { name: 'Tarun Sisodiya', role: 'Backend & API Engineer' },
  { name: 'Krishna Kumar Sharma', role: 'AI & QA Engineer' },
];

/**
 * Clean B2B SaaS footer with system status, Team Mindrift credits, and quick links.
 */
export default function Footer({ onLaunchWorkspace, onNavigateHome, healthStatus = 'checking' }) {
  const isOnline = healthStatus === 'ok';

  return (
    <footer className="border-t border-slate-200/80 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          {/* Brand column */}
          <div className="md:col-span-5">
            <BriefReadyLogo />
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-500">
              AI-assisted scope verification with deterministic Pydantic guardrails, verbatim
              source citations, and human-in-the-loop review before any quote is sent.
            </p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-[#FAFAFA] px-3 py-1 text-xs font-medium text-slate-700">
              <span className="relative flex h-2 w-2">
                {isOnline && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                )}
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    isOnline ? 'bg-emerald-500' : 'bg-amber-400'
                  }`}
                />
              </span>
              {isOnline ? 'All Systems Operational' : 'Backend Ready on Local Port 8000'}
            </div>
          </div>

          {/* Product links */}
          <div className="md:col-span-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
              Product
            </h3>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-500">
              <li>
                <button
                  type="button"
                  onClick={onNavigateHome}
                  className="transition-colors hover:text-slate-900"
                >
                  Overview
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onLaunchWorkspace()}
                  className="transition-colors hover:text-slate-900"
                >
                  Interactive Workspace
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onLaunchWorkspace('vague-website')}
                  className="transition-colors hover:text-slate-900"
                >
                  Vague Website Demo
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onLaunchWorkspace('complete-spec')}
                  className="transition-colors hover:text-slate-900"
                >
                  Complete Spec Benchmark
                </button>
              </li>
            </ul>
          </div>

          {/* Team Mindrift credits */}
          <div className="md:col-span-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
              Built by Team Mindrift
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              {TEAM_MINDRIFT.map((member) => (
                <li
                  key={member.name}
                  className="flex items-center justify-between gap-3 border-b border-slate-100 pb-1.5 last:border-0"
                >
                  <span className="font-medium text-slate-800">{member.name}</span>
                  <span className="text-xs text-slate-500">{member.role}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-6 text-xs text-slate-400">
          <p>BriefReady · Baseline Specification BR-SED-2027-V1.0 · 100% Free &amp; Open-Source Stack</p>
          <p>Clarity builds better products.</p>
        </div>
      </div>
    </footer>
  );
}

