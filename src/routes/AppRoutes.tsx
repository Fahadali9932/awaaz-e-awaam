import React from 'react';
import { CitizenPageSkeleton, type CitizenSkeletonKind } from '../components/citizen/CitizenSkeleton';
import { Routes, Route, Navigate, useSearchParams } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { CitizenLayout } from '../components/layout/CitizenLayout';
const LandingPage = React.lazy(() => import('../features/landing/LandingPage').then(module => ({ default: module.LandingPage })));
const AboutPage = React.lazy(() => import('../features/information/pages/AboutPage').then(module => ({ default: module.AboutPage })));
const ContactPage = React.lazy(() => import('../features/information/pages/ContactPage').then(module => ({ default: module.ContactPage })));
const PrivacyPolicyPage = React.lazy(() => import('../features/information/pages/PrivacyPolicyPage').then(module => ({ default: module.PrivacyPolicyPage })));
const TermsOfUsePage = React.lazy(() => import('../features/information/pages/TermsOfUsePage').then(module => ({ default: module.TermsOfUsePage })));
const FaqPage = React.lazy(() => import('../features/information/pages/FaqPage').then(module => ({ default: module.FaqPage })));
const ComplaintForm = React.lazy(() => import('../features/citizen/ComplaintForm').then(module => ({ default: module.ComplaintForm })));
const ComplaintTracker = React.lazy(() => import('../features/citizen/ComplaintTracker').then(module => ({ default: module.ComplaintTracker })));
const KarachiIssuesMapPage = React.lazy(() => import('../features/citizen/KarachiIssuesMapPage').then(module => ({ default: module.KarachiIssuesMapPage })));
const CitizenAccountPage = React.lazy(() => import('../features/citizen/account/CitizenAccountPage').then(module => ({ default: module.CitizenAccountPage })));
const CitizenDashboard = React.lazy(() => import('../features/citizen/CitizenDashboard').then(module => ({ default: module.CitizenDashboard })));
const LoginPage = React.lazy(() => import('../features/auth/LoginPage').then(module => ({ default: module.LoginPage })));
const RegisterPage = React.lazy(() => import('../features/auth/RegisterPage').then(module => ({ default: module.RegisterPage })));
const ResetPasswordPage = React.lazy(() => import('../features/auth/ResetPasswordPage').then(module => ({ default: module.ResetPasswordPage })));
import { CitizenRequiredRoute } from '../features/auth/CitizenRequiredRoute';
import { DepartmentPortalLayout } from '../features/department/DepartmentPortalLayout';
import { DepartmentDashboardPage } from '../features/department/DepartmentDashboardPage';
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
import { HodLoginPage } from '../features/department/auth/HodLoginPage';
import { OfficerLoginPage } from '../features/department/auth/OfficerLoginPage';
import { DepartmentRoleBoundary } from '../features/department/DepartmentRoleBoundary';
import { StaffAccessRequestPage } from '../features/department/StaffAccessRequestPage';
import { AdminLoginPage } from '../features/auth/pages/AdminLoginPage';
import { AdminRequestsPage } from '../features/auth/pages/AdminRequestsPage';
import { AdminAccessPage } from '../features/auth/pages/AdminAccessPage';
import { AiControlCenterPage } from '../features/admin/ai/AiControlCenterPage';
import { AdminDesktopGate } from '../features/admin/AdminDesktopGate';

// Lazy, development-only chunk. The import is eliminated from production builds.
const DevCitizenDashboard = import.meta.env.DEV
  ? React.lazy(() => import('../features/citizen/dev/DevCitizenDashboard'))
  : null;

function citizenPage(kind: CitizenSkeletonKind, page: React.ReactElement) {
  return <React.Suspense fallback={<CitizenPageSkeleton kind={kind} />}>{page}</React.Suspense>;
}

export const AppRoutes: React.FC = () => {
  const portalTarget = (import.meta.env.VITE_PORTAL_TARGET || 'all').toLowerCase();
  const isCitizenOnly = portalTarget === 'citizen';

  return (
    <Routes>
      {/* Public Citizen Portal routes */}
      <Route element={<AppLayout />}>
        <Route path="/" element={citizenPage('home', <LandingPage />)} />
        <Route path="/about" element={citizenPage('information', <AboutPage />)} />
        <Route path="/privacy-policy" element={citizenPage('information', <PrivacyPolicyPage />)} />
        <Route path="/privacy" element={<Navigate to="/privacy-policy" replace />} />
        <Route path="/terms-of-use" element={citizenPage('information', <TermsOfUsePage />)} />
        <Route path="/terms" element={<Navigate to="/terms-of-use" replace />} />
        <Route path="/faq" element={citizenPage('information', <FaqPage />)} />
        <Route path="/contact" element={citizenPage('information', <ContactPage />)} />
        {/* Keep the in-progress form available so a failed or expired session never
            discards entered details. Submission itself checks for a live session. */}
        <Route path="/submit" element={citizenPage('form', <ComplaintForm />)} />
        <Route path="/write-complaint" element={<Navigate to="/submit" replace />} />
        <Route path="/track" element={citizenPage('tracking', <ComplaintTracker />)} />
        <Route path="/karachi-map" element={citizenPage('map', <KarachiIssuesMapPage />)} />
        <Route path="/track/:referenceNumber" element={citizenPage('tracking', <ComplaintTracker />)} />
        {/* Citizen Auth routes */}
        <Route path="/account" element={citizenPage('account', <CitizenAccountPage />)} />
        <Route path="/login" element={citizenPage('auth', <LoginPage />)} />
        <Route path="/register" element={citizenPage('auth', <RegisterPage />)} />
        <Route path="/reset-password" element={citizenPage('auth', <ResetPasswordPage />)} />
      </Route>

      {/* Staff & Administrator Management Routes (Excluded in Citizen-only builds) */}
      {!isCitizenOnly ? (
        <>
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route element={<AdminDesktopGate />}>
            <Route path="/admin/requests" element={<AdminRequestsPage />} />
            <Route path="/admin/access" element={<AdminAccessPage />} />
            <Route path="/admin/ai" element={<AiControlCenterPage />} />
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
      <Route element={<CitizenLayout />}>
        <Route path="/dashboard" element={<CitizenRequiredRoute>{citizenPage('dashboard', <CitizenDashboard />)}</CitizenRequiredRoute>} />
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
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};
