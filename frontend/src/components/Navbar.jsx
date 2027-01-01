import React from 'react';
import { ArrowRight, Cloud, Cpu } from 'lucide-react';

/**
 * Custom geometric SVG logo mark for BriefReady.
 */
export function BriefReadyLogo({ dark = false }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="32"
          height="32"
          rx="8"
          fill={dark ? '#FFFFFF' : '#0F172A'}
        />
        <rect
          x="7"
          y="8.5"
          width="18"
          height="2.8"
          rx="1.4"
          fill="#14B8A6"
        />
        <rect
          x="7"
          y="14.6"
          width="12"
          height="2.8"
          rx="1.4"
          fill={dark ? '#0F172A' : '#FFFFFF'}
        />
        <path
          d="M7 21.8L10.3 24.8L16.5 19"
          stroke="#10B981"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className={`font-display text-[17px] font-bold tracking-tight ${
          dark ? 'text-white' : 'text-slate-900'
        }`}
      >
        Brief<span className={dark ? 'text-teal-400' : 'text-teal-600'}>Ready</span>
      </span>
    </span>
  );
}

/**
 * Sticky glassmorphic top navigation bar shared on HomePage.
 */
export default function Navbar({
  onLaunchWorkspace,
  onNavigateHome,
  privacyMode = 'cloud',
  onTogglePrivacy,
  healthStatus = 'checking',
}) {
  const scrollTo = (id) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <button
          type="button"
          onClick={onNavigateHome}
          className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/20"
          aria-label="BriefReady home"
        >
          <BriefReadyLogo />
        </button>

        {/* Smooth section links */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-7 text-[13px] font-medium text-slate-600 md:flex"
        >
          <button
            type="button"
            onClick={() => scrollTo('how-it-works')}
            className="transition-colors hover:text-slate-900"
          >
            How it Works
          </button>
          <button
            type="button"
            onClick={() => scrollTo('features')}
            className="transition-colors hover:text-slate-900"
          >
            Features
          </button>
          <button
            type="button"
            onClick={() => scrollTo('live-demo')}
            className="transition-colors hover:text-slate-900"
          >
            Live Demo
          </button>
        </nav>

        {/* Right actions */}
        <div className="flex items-center gap-2.5">
          {/* Interactive Privacy Mode Badge */}
          <button
            type="button"
            onClick={onTogglePrivacy}
            title="Toggle between Cloud Free Tier and 100% Offline Local Privacy Mode"
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all sm:inline-flex ${
              privacyMode === 'local'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200/80 bg-white text-slate-700 hover:border-slate-300'
            }`}
          >
            {privacyMode === 'local' ? (
              <>
                <Cpu className="h-3 w-3 text-teal-400" aria-hidden="true" />
                Local Privacy
              </>
            ) : (
              <>
                <Cloud className="h-3 w-3 text-teal-600" aria-hidden="true" />
                Cloud Free
              </>
            )}
            <span
              className={`ml-0.5 h-1.5 w-1.5 rounded-full ${
                healthStatus === 'ok' ? 'bg-emerald-500' : 'bg-slate-300'
              }`}
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            onClick={() => onLaunchWorkspace()}
            className="group inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-2 text-[13px] font-semibold text-white shadow-hairline transition-all hover:bg-slate-800 hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30"
          >
            Launch Workspace
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
    </header>
  );
}

