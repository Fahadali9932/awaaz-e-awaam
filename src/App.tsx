import React, { useLayoutEffect, useEffect } from 'react';
import { BrowserRouter, useLocation } from 'react-router-dom';
import { LanguageProvider } from './context/LanguageContext';
import { AdminAuthProvider } from './context/AdminAuthContext';
import { DepartmentAuthProvider } from './context/DepartmentAuthContext';
import { AppRoutes } from './routes/AppRoutes';
import { useCivicTheme } from './features/department/hooks/useCivicTheme';
import { CitizenConnectivityBoundary, CitizenRenderBoundary } from './features/citizen/errors/CitizenErrorPage';
import { ReleaseMetadata } from './components/layout/ReleaseMetadata';
import { initialStaffPortalScope, isSupabaseConfigured, staffPortalScope } from './lib/supabase';

import { citizenCookieSessionsEnabled, startCitizenActivity } from './lib/citizenSessionApi';
import { migrateLegacyCitizenSession } from './lib/legacyCitizenSession';
import { clearLegacyStaffTokens,staffCookieSessionsEnabled } from './lib/staffSessionApi';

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

// A full document navigation across session scopes constructs the correct auth client
// before rendering any route that could use the previous portal's credentials.
const PortalSessionBoundary: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname } = useLocation();
  const changed = isSupabaseConfigured() && staffPortalScope(pathname) !== initialStaffPortalScope;
  useLayoutEffect(() => { if (changed) window.location.reload(); }, [changed, pathname]);
  return changed ? <main role="status" aria-label="Opening workspace" className="min-h-screen grid place-items-center"><div className="size-8 rounded-full border-2 border-[#681822] border-t-transparent motion-safe:animate-spin" aria-hidden="true"/></main> : <>{children}</>;
};

export const App: React.FC = () => {
  useCivicTheme();
  useLayoutEffect(()=>{if(staffCookieSessionsEnabled)clearLegacyStaffTokens();},[]);
  useEffect(() => {
    if (!citizenCookieSessionsEnabled || initialStaffPortalScope) return;
    void migrateLegacyCitizenSession();
    return startCitizenActivity();
  }, []);
  return (
    <BrowserRouter>
      <ScrollToTop />
      <PortalSessionBoundary>
      <LanguageProvider>
        <ReleaseMetadata />
        {citizenCookieSessionsEnabled && !initialStaffPortalScope ? <CitizenRenderBoundary><CitizenConnectivityBoundary><AppRoutes /></CitizenConnectivityBoundary></CitizenRenderBoundary> : <AdminAuthProvider>
          <DepartmentAuthProvider>
            <CitizenRenderBoundary><CitizenConnectivityBoundary><AppRoutes /></CitizenConnectivityBoundary></CitizenRenderBoundary>
          </DepartmentAuthProvider>
        </AdminAuthProvider>}
      </LanguageProvider>
      </PortalSessionBoundary>
    </BrowserRouter>
  );
};

export default App;
