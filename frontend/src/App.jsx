import React, { useEffect, useState } from 'react';
import HomePage from './pages/HomePage.jsx';
import WorkspacePage from './pages/WorkspacePage.jsx';
import MagicLinkPage from './pages/MagicLinkPage.jsx';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

function parseHashRoute() {
  const hash = window.location.hash || '#/';
  if (hash.startsWith('#/magic/')) {
    const token = decodeURIComponent(hash.slice('#/magic/'.length).split('?')[0]);
    if (token) return { page: 'magic', token };
  }
  if (hash.startsWith('#/workspace')) {
    return { page: 'workspace', token: null };
  }
  return { page: 'home', token: null };
}

/**
 * Top-level SaaS shell wiring seamless hash-synced navigation between
 * HomePage (#/), WorkspacePage (#/workspace), and zero-login MagicLinkPage (#/magic/<token>).
 */
export default function App() {
  const [route, setRoute] = useState(parseHashRoute);
  const [pendingTemplateId, setPendingTemplateId] = useState(null);
  const [privacyMode, setPrivacyMode] = useState('cloud');
  const [healthStatus, setHealthStatus] = useState('checking');

  useEffect(() => {
    const onHashChange = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/health`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) {
          setHealthStatus(data?.status === 'ok' ? 'ok' : 'offline');
        }
      })
      .catch(() => {
        if (!cancelled) setHealthStatus('offline');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const navigateHome = () => {
    window.location.hash = '#/';
    setRoute({ page: 'home', token: null });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const launchWorkspace = (templateId = null) => {
    setPendingTemplateId(templateId || null);
    window.location.hash = '#/workspace';
    setRoute({ page: 'workspace', token: null });
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const togglePrivacy = () => {
    setPrivacyMode((prev) => (prev === 'cloud' ? 'local' : 'cloud'));
  };

  if (route.page === 'magic' && route.token) {
    return <MagicLinkPage token={route.token} onNavigateHome={navigateHome} />;
  }

  if (route.page === 'workspace') {
    return (
      <WorkspacePage
        onBackHome={navigateHome}
        privacyMode={privacyMode}
        onSetPrivacyMode={setPrivacyMode}
        healthStatus={healthStatus}
        initialTemplateId={pendingTemplateId}
        onTemplateConsumed={() => setPendingTemplateId(null)}
      />
    );
  }

  return (
    <HomePage
      onLaunchWorkspace={launchWorkspace}
      onNavigateHome={navigateHome}
      privacyMode={privacyMode}
      onTogglePrivacy={togglePrivacy}
      healthStatus={healthStatus}
    />
  );
}
