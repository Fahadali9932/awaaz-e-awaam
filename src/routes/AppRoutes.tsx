import React from 'react';
import { Routes, Route, Navigate, useSearchParams } from 'react-router-dom';
import { CitizenNotFoundPage, CitizenOfflineRoute } from '../features/citizen/errors/CitizenErrorPage';
import { useLanguage } from '../context/LanguageContext';
import { AppLayout } from '../components/layout/AppLayout';
import { CitizenLayout } from '../components/layout/CitizenLayout';
import { CitizenWorkspaceLayout } from '../components/layout/CitizenWorkspaceLayout';
import { LandingPage } from '../features/landing/LandingPage';
import { CitizenRequiredRoute } from '../features/auth/CitizenRequiredRoute';
// Legacy /department/login redirector: without role redirects to Homepage (/), otherwise routes to dedicated portal
const LegacyDepartmentLoginRedirect: React.FC = () => {
  const [searchParams] = useSearchParams();
  const role = searchParams.get('role')?.toLowerCase();
  const dept = searchParams.get('dept');
  const deptQuery = dept ? `?dept=${encodeURIComponent(dept)}` : '';

  if (role === 'head') {
    return <Navigate to={`/department/head/login${deptQuery}`} replace />;
  }
  if (role === 'officer') {
    return <Navigate to={`/department/officer/login${deptQuery}`} replace />;
  }
  return <Navigate to="/" replace />;
};

import { AboutPage } from '../features/information/pages/AboutPage';
import { ContactPage } from '../features/information/pages/ContactPage';
import { PrivacyPolicyPage } from '../features/information/pages/PrivacyPolicyPage';
import { TermsOfUsePage } from '../features/information/pages/TermsOfUsePage';
import { FaqPage } from '../features/information/pages/FaqPage';
const ComplaintForm = React.lazy(() => import('../features/citizen/ComplaintForm').then(module => ({ default: module.ComplaintForm })));
const ComplaintTracker = React.lazy(() => import('../features/citizen/ComplaintTracker').then(module => ({ default: module.ComplaintTracker })));
const KarachiIssuesMapPage = React.lazy(() => import('../features/citizen/KarachiIssuesMapPage').then(module => ({ default: module.KarachiIssuesMapPage })));
const CitizenAccountPage = React.lazy(() => import('../features/citizen/account/CitizenAccountPage').then(module => ({ default: module.CitizenAccountPage })));
const CitizenDashboard = React.lazy(() => import('../features/citizen/CitizenDashboard').then(module => ({ default: module.CitizenDashboard })));
const LoginPage = React.lazy(() => import('../features/auth/LoginPage').then(module => ({ default: module.LoginPage })));
const RegisterPage = React.lazy(() => import('../features/auth/RegisterPage').then(module => ({ default: module.RegisterPage })));
const ConfirmSignupPage = React.lazy(() => import('../features/auth/ConfirmSignupPage').then(module => ({ default: module.ConfirmSignupPage })));
const ResetPasswordPage = React.lazy(() => import('../features/auth/ResetPasswordPage').then(module => ({ default: module.ResetPasswordPage })));
const DepartmentPortalLayout = React.lazy(() => import('../features/department/DepartmentPortalLayout').then(module => ({ default: module.DepartmentPortalLayout })));
const DepartmentDashboardPage = React.lazy(() => import('../features/department/DepartmentDashboardPage').then(module => ({ default: module.DepartmentDashboardPage })));
const HodLoginPage = React.lazy(() => import('../features/department/auth/HodLoginPage').then(module => ({ default: module.HodLoginPage })));
const OfficerLoginPage = React.lazy(() => import('../features/department/auth/OfficerLoginPage').then(module => ({ default: module.OfficerLoginPage })));
const DepartmentRoleBoundary = React.lazy(() => import('../features/department/DepartmentRoleBoundary').then(module => ({ default: module.DepartmentRoleBoundary })));
const StaffAccessRequestPage = React.lazy(() => import('../features/department/StaffAccessRequestPage').then(module => ({ default: module.StaffAccessRequestPage })));
const AdminLoginPage = React.lazy(() => import('../features/auth/pages/AdminLoginPage').then(module => ({ default: module.AdminLoginPage })));
const AdminRequestsPage = React.lazy(() => import('../features/auth/pages/AdminRequestsPage').then(module => ({ default: module.AdminRequestsPage })));
const AdminAccessPage = React.lazy(() => import('../features/auth/pages/AdminAccessPage').then(module => ({ default: module.AdminAccessPage })));
const AiControlCenterPage = React.lazy(() => import('../features/admin/ai/AiControlCenterPage').then(module => ({ default: module.AiControlCenterPage })));
const UnclassifiedComplaintsPage = React.lazy(() => import('../features/admin/triage/UnclassifiedComplaintsPage').then(module => ({ default: module.UnclassifiedComplaintsPage })));
const AdminDesktopGate = React.lazy(() => import('../features/admin/AdminDesktopGate').then(module => ({ default: module.AdminDesktopGate })));

// Lazy, development-only chunk. The import is eliminated from production builds.
const DevCitizenDashboard = import.meta.env.DEV
  ? React.lazy(() => import('../features/citizen/dev/DevCitizenDashboard'))
  : null;

function RouteLoading() {
  const { isRTL } = useLanguage();
  return <div role="status" className="min-h-[45svh] grid place-items-center px-4 py-16 text-sm text-[#625D58]">{isRTL ? 'صفحہ کھل رہا ہے…' : 'Opening page…'}</div>;
}

export const AppRoutes: React.FC = () => {
  const portalTarget = (import.meta.env.VITE_PORTAL_TARGET || 'all').toLowerCase();
  const isCitizenOnly = portalTarget === 'citizen';

  return (
    <React.Suspense fallback={<RouteLoading />}>
    <Routes>
      {/* Public Citizen Portal routes */}
      <Route element={<AppLayout />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
        <Route path="/privacy" element={<Navigate to="/privacy-policy" replace />} />
        <Route path="/terms-of-use" element={<TermsOfUsePage />} />
        <Route path="/terms" element={<Navigate to="/terms-of-use" replace />} />
        <Route path="/faq" element={<FaqPage />} />
        <Route path="/contact" element={<ContactPage />} />
        {/* Keep the in-progress form available so a failed or expired session never
            discards entered details. Submission itself checks for a live session. */}
        <Route path="/submit" element={<ComplaintForm />} />
        <Route path="/write-complaint" element={<Navigate to="/submit" replace />} />
        <Route path="/track" element={<ComplaintTracker />} />
        <Route path="/karachi-map" element={<KarachiIssuesMapPage />} />
        <Route path="/track/:referenceNumber" element={<ComplaintTracker />} />
        {/* Citizen Auth routes */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/auth/confirm" element={<ConfirmSignupPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
      </Route>

      {/* Staff & Administrator Management Routes (Excluded in Citizen-only builds) */}
      {!isCitizenOnly ? (
        <>
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route element={<AdminDesktopGate />}>
            <Route path="/admin/requests" element={<AdminRequestsPage />} />
            <Route path="/admin/access" element={<AdminAccessPage />} />
            <Route path="/admin/ai" element={<AiControlCenterPage />} />
            <Route path="/admin/unclassified" element={<UnclassifiedComplaintsPage />} />
          </Route>
          <Route path="/admin/overview" element={<Navigate to="/admin/requests" replace />} />
          <Route path="/admin" element={<Navigate to="/admin/requests" replace />} />

          {/* Department Portal Workspace */}
          <Route element={<DepartmentPortalLayout />}>
            <Route path="/department" element={<DepartmentDashboardPage />} />
            <Route path="/department/dashboard" element={<Navigate to="/department" replace />} />
            <Route path="/department/login" element={<LegacyDepartmentLoginRedirect />} />
            <Route path="/department/head/login" element={<HodLoginPage />} />
            <Route path="/department/officer/login" element={<OfficerLoginPage />} />
            <Route path="/department/request-access" element={<StaffAccessRequestPage />} />
            <Route path="/department/head" element={<DepartmentRoleBoundary expectedRole="head" />} />
            <Route path="/department/officer" element={<DepartmentRoleBoundary expectedRole="officer" />} />
            <Route path="/department/settings" element={<Navigate to="/department?view=overview" replace />} />
            <Route path="/department/complaints/:referenceNumber" element={<DepartmentDashboardPage />} />
            <Route path="/department/:referenceNumber" element={<DepartmentDashboardPage />} />
          </Route>
        </>
      ) : (
        <>
          <Route path="/admin/*" element={<Navigate to="/" replace />} />
          <Route path="/department/*" element={<Navigate to="/" replace />} />
        </>
      )}

      {/* Authenticated Citizen Workspace layout */}
      <Route element={<CitizenWorkspaceLayout />}>
        <Route path="/account" element={<CitizenAccountPage />} />
        <Route path="/dashboard" element={<CitizenRequiredRoute><CitizenDashboard /></CitizenRequiredRoute>} />
      </Route>

      {/* Isolated development-only demonstration harness (stripped in production builds) */}
      {import.meta.env.DEV && DevCitizenDashboard && (
        <Route element={<CitizenLayout />}>
          <Route
            path="/dev/harness/citizen-dashboard"
            element={<React.Suspense fallback={<div role="status">Loading demonstration…</div>}><DevCitizenDashboard /></React.Suspense>}
          />
        </Route>
      )}

      {/* Fallback route */}
      <Route path="/offline" element={<CitizenOfflineRoute />} />
      <Route path="*" element={<CitizenNotFoundPage />} />
    </Routes>
    </React.Suspense>
  );
};
