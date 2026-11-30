import React, { useEffect, useLayoutEffect } from 'react';
import { citizenCookieSessionsEnabled, initialStaffPortal, requiresPortalReload } from './lib/portalSessionBoundary';
import { migrateLegacyCitizenSession } from './lib/legacyCitizenSession';
import { BrowserRouter, useLocation } from 'react-router-dom';
import { LanguageProvider } from './context/LanguageContext';
import { AdminAuthProvider } from './context/AdminAuthContext';
import { DepartmentAuthProvider } from './context/DepartmentAuthContext';
import { AppRoutes } from './routes/AppRoutes';
import { useCivicTheme } from './features/department/hooks/useCivicTheme';
import { ReleaseMetadata } from './components/layout/ReleaseMetadata';

const ScrollToTop: React.FC = () => {
  const { pathname, hash } = useLocation();

  useLayoutEffect(() => {
    if (hash) {
      const el = document.getElementById(hash.slice(1));
      if (el) {
        el.scrollIntoView({ behavior: 'instant' });
        return;
      }
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname, hash]);

  return null;
};

// Reinitialize the appropriate browser client only when crossing between the
// separate citizen and staff route families. Internal navigation remains SPA.
const PortalProviders: React.FC = () => {
  const location = useLocation();
  const reload = requiresPortalReload(location.pathname);
  useEffect(() => {
    if (reload) window.location.replace(window.location.href);
    else if (citizenCookieSessionsEnabled && !initialStaffPortal) void migrateLegacyCitizenSession();
  }, [reload]);
  if (reload) return <div role="status" className="p-8 text-center">Opening portal…</div>;
  if (citizenCookieSessionsEnabled && !initialStaffPortal) return <AppRoutes />;
  return <AdminAuthProvider><DepartmentAuthProvider><AppRoutes /></DepartmentAuthProvider></AdminAuthProvider>;
};

export const App: React.FC = () => {
  useCivicTheme();
  return (
    <BrowserRouter>
      <ReleaseMetadata />
      <ScrollToTop />
      <LanguageProvider>
        <PortalProviders />
      </LanguageProvider>
    </BrowserRouter>
  );
};

export default App;
