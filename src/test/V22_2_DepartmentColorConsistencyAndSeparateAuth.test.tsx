import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { DepartmentAuthProvider } from '../context/DepartmentAuthContext';
import { HodLoginPage } from '../features/department/auth/HodLoginPage';
import { OfficerLoginPage } from '../features/department/auth/OfficerLoginPage';
import { V20PortalLayout } from '../features/department/components/v20/V20PortalLayout';
import { DesktopRequiredScreen } from '../features/department/device/DesktopRequiredScreen';
import {
  canonicalizeDepartmentKey,
  DEPARTMENT_ATMOSPHERES,
  getDepartmentAtmosphereBackgroundVariables,
  STAFF_DEPARTMENTS,
} from '../features/department/services/departmentThemes';
import { syncDocumentDepartment } from '../features/department/hooks/useCivicTheme';
import { fieldOperations } from '../features/department/services/fieldOperations';
import { getLocalDemoCredentials } from '../services/localDemoCredentials';
import { localSupabaseAdapter } from '../services/LocalSupabaseAdapter';

describe('AWAAZ-E-AWAM — Phase V22.2: Final Department Color Consistency & Separate Staff Authentication', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    localSupabaseAdapter.resetToDefault();
    document.documentElement.removeAttribute('data-dept');
    document.documentElement.removeAttribute('data-theme');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('1. Department Color Consistency & Viewport Scoping', () => {
    it('defines distinct atmospheric color palettes for all 7 departments with approved single-hue themes', () => {
      const expectedKeys = ['kmc', 'kelectric', 'kwsc', 'ssgc', 'sswmb', 'sbca', 'admin'] as const;

      for (const key of expectedKeys) {
        const canonical = canonicalizeDepartmentKey(key);
        const atmosphere = DEPARTMENT_ATMOSPHERES[canonical];
        expect(atmosphere).toBeDefined();
        expect(atmosphere.deep).toMatch(/^#[0-9A-Fa-f]{6}$/);
        expect(atmosphere.highlight).toMatch(/^#[0-9A-Fa-f]{6}$/);
        expect(atmosphere.spotlightDark).toContain('rgba(');
      }
    });

    it('uses identical department-specific dark and light backgrounds on HOD and Officer login screens', () => {
      for (const department of STAFF_DEPARTMENTS) {
        const atmosphere = DEPARTMENT_ATMOSPHERES[department.key];

        localStorage.setItem('awaaz_dept_theme_mode', 'dark');
        const headView = render(
          <MemoryRouter initialEntries={[`/department/head/login?dept=${department.key}`]}>
            <DepartmentAuthProvider>
              <Routes>
                <Route path="/department/head/login" element={<HodLoginPage />} />
              </Routes>
            </DepartmentAuthProvider>
          </MemoryRouter>
        );

        const headRoot = headView.getByTestId('hod-login-page');
        expect(headRoot).toHaveAttribute('data-dept', department.key);
        expect(headRoot.style.getPropertyValue('--v20-bg-base')).toBe(atmosphere.deep);
        expect(headRoot.style.getPropertyValue('--v20-bg-mid')).toBe(atmosphere.mid);
        expect(headRoot.style.getPropertyValue('--v20-bg-deep')).toBe(atmosphere.deep);
        expect(headRoot.querySelector('.v20-atmospheric-background')).not.toBeNull();
        const headDark = {
          base: headRoot.style.getPropertyValue('--v20-bg-base'),
          mid: headRoot.style.getPropertyValue('--v20-bg-mid'),
          deep: headRoot.style.getPropertyValue('--v20-bg-deep'),
        };

        fireEvent.click(headView.getByTestId('hod-login-theme-toggle'));
        const headLight = {
          base: headRoot.style.getPropertyValue('--v20-bg-base'),
          mid: headRoot.style.getPropertyValue('--v20-bg-mid'),
          deep: headRoot.style.getPropertyValue('--v20-bg-deep'),
        };
        expect(headLight).toEqual({
          base: atmosphere.lightBase,
          mid: atmosphere.lightMid,
          deep: atmosphere.lightDeep,
        });
        headView.unmount();

        localStorage.setItem('awaaz_dept_theme_mode', 'dark');
        const officerView = render(
          <MemoryRouter initialEntries={[`/department/officer/login?dept=${department.key}`]}>
            <DepartmentAuthProvider>
              <Routes>
                <Route path="/department/officer/login" element={<OfficerLoginPage />} />
              </Routes>
            </DepartmentAuthProvider>
          </MemoryRouter>
        );

        const officerRoot = officerView.getByTestId('officer-login-page');
        expect(officerRoot).toHaveAttribute('data-dept', department.key);
        expect(officerRoot.style.getPropertyValue('--v20-bg-base')).toBe(atmosphere.deep);
        expect(officerRoot.style.getPropertyValue('--v20-bg-mid')).toBe(atmosphere.mid);
        expect(officerRoot.style.getPropertyValue('--v20-bg-deep')).toBe(atmosphere.deep);
        expect(officerRoot.querySelector('.v20-atmospheric-background')).not.toBeNull();
        expect({
          base: officerRoot.style.getPropertyValue('--v20-bg-base'),
          mid: officerRoot.style.getPropertyValue('--v20-bg-mid'),
          deep: officerRoot.style.getPropertyValue('--v20-bg-deep'),
        }).toEqual(headDark);

        fireEvent.click(officerView.getByTestId('officer-login-theme-toggle'));
        expect({
          base: officerRoot.style.getPropertyValue('--v20-bg-base'),
          mid: officerRoot.style.getPropertyValue('--v20-bg-mid'),
          deep: officerRoot.style.getPropertyValue('--v20-bg-deep'),
        }).toEqual(headLight);
        officerView.unmount();
      }
    });

    it('applies the exact login department atmosphere inside both authenticated workspaces in dark and light mode', () => {
      for (const department of STAFF_DEPARTMENTS) {
        const atmosphere = DEPARTMENT_ATMOSPHERES[department.key];

        for (const role of ['head', 'officer'] as const) {
          for (const themeMode of ['dark', 'light'] as const) {
            const view = render(
              <V20PortalLayout
                departmentCode={department.key}
                departmentName={department.name}
                role={role}
                username="staff-theme-test"
                themeMode={themeMode}
                onToggleTheme={() => {}}
                onSignOut={() => {}}
                activeTab="home"
                onSelectTab={() => {}}
                tabs={[]}
              >
                <div>Workspace content</div>
              </V20PortalLayout>
            );

            const root = view.getByTestId('v20-portal-root');
            const expected = getDepartmentAtmosphereBackgroundVariables(atmosphere, themeMode);
            expect(root).toHaveAttribute('data-dept', department.key);
            expect(root).toHaveAttribute('data-role', role);
            expect(root).toHaveAttribute('data-theme', themeMode);
            expect(root.style.getPropertyValue('--v20-bg-base')).toBe(expected['--v20-bg-base']);
            expect(root.style.getPropertyValue('--v20-bg-mid')).toBe(expected['--v20-bg-mid']);
            expect(root.style.getPropertyValue('--v20-bg-deep')).toBe(expected['--v20-bg-deep']);
            expect(root.querySelector('.v20-atmospheric-background')).not.toBeNull();

            if (themeMode === 'light') {
              expect(root).toHaveClass('v20-light-mode');
            } else {
              expect(root).not.toHaveClass('v20-light-mode');
            }

            view.unmount();
          }
        }
      }
    });

    it('DesktopRequiredScreen applies correct data-dept and theme attributes preventing grey root fallback', () => {
      const { container } = render(
        <MemoryRouter>
          <DesktopRequiredScreen
            portalType="department"
            departmentCode="SSWMB"
            departmentName="Sindh Solid Waste Management Board"
            role="head"
            themeMode="dark"
          />
        </MemoryRouter>
      );

      const root = container.querySelector('.v20-desktop-restriction-root');
      expect(root).not.toBeNull();
      expect(root).toHaveAttribute('data-dept', 'sswmb');
      expect(root).toHaveAttribute('data-theme', 'dark');
      expect(root).toHaveClass('v20-portal-root');

      // Verify light mode class attachment
      const { container: lightContainer } = render(
        <MemoryRouter>
          <DesktopRequiredScreen
            portalType="department"
            departmentCode="KE"
            departmentName="K-Electric"
            role="head"
            themeMode="light"
          />
        </MemoryRouter>
      );

      const lightRoot = lightContainer.querySelector('.v20-desktop-restriction-root');
      expect(lightRoot).toHaveAttribute('data-dept', 'kelectric');
      expect(lightRoot).toHaveAttribute('data-theme', 'light');
      expect(lightRoot).toHaveClass('v20-light-mode');
    });

    it('syncDocumentDepartment synchronizes root data-dept onto document element', () => {
      syncDocumentDepartment('sswmb');
      expect(document.documentElement.getAttribute('data-dept')).toBe('sswmb');

      syncDocumentDepartment('ke');
      expect(document.documentElement.getAttribute('data-dept')).toBe('kelectric');
    });
  });

  describe('2. Dedicated HOD Sign-In Experience (HodLoginPage)', () => {
    it('renders asymmetric editorial desktop layout with Department Head heading and agency context', () => {
      render(
        <MemoryRouter initialEntries={['/department/head/login?dept=kmc']}>
          <DepartmentAuthProvider>
            <Routes>
              <Route path="/department/head/login" element={<HodLoginPage />} />
            </Routes>
          </DepartmentAuthProvider>
        </MemoryRouter>
      );

      expect(screen.getByRole('heading', { name: /Department Head/i })).toBeInTheDocument();
      expect(screen.getByText(/KARACHI METROPOLITAN CORPORATION/i)).toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: 'Username' })).toBeInTheDocument();
      expect(screen.getByLabelText(/Access key \(local demo\)/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Sign In$/i })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /Officer sign-in/i })).not.toBeInTheDocument();
    });

    it('switching department via change department action navigates to stage 1 selection', () => {
      render(
        <MemoryRouter initialEntries={['/department/head/login?dept=kmc']}>
          <DepartmentAuthProvider>
            <Routes>
              <Route path="/department/head/login" element={<HodLoginPage />} />
            </Routes>
          </DepartmentAuthProvider>
        </MemoryRouter>
      );

      // Click "Change department"
      const changeBtn = screen.getByTestId('hod-change-dept-header-btn');
      fireEvent.click(changeBtn);

      // Now in Stage 1: Department Selection
      expect(screen.getByRole('heading', { name: /Select your department/i })).toBeInTheDocument();
      expect(screen.queryByRole('textbox', { name: 'Username' })).not.toBeInTheDocument();
    });

    it('enforces role separation by rejecting officer credentials at HOD sign-in', async () => {
      render(
        <MemoryRouter initialEntries={['/department/head/login?dept=kmc']}>
          <DepartmentAuthProvider>
            <Routes>
              <Route path="/department/head/login" element={<HodLoginPage />} />
              <Route path="/department/head" element={<h1>Head Workspace Loaded</h1>} />
            </Routes>
          </DepartmentAuthProvider>
        </MemoryRouter>
      );

      fireEvent.change(screen.getByRole('textbox', { name: 'Username' }), {
        target: { value: 'roads-02' },
      });
      fireEvent.change(screen.getByLabelText(/Access key \(local demo\)/i), {
        target: { value: getLocalDemoCredentials().staffPassword },
      });
      fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

      // Should show strict role mismatch alert without cross-portal links
      expect(
        await screen.findByText(/This sign-in is reserved for Department Heads/i)
      ).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /Open Officer sign-in/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Head Workspace Loaded' })).not.toBeInTheDocument();
    });

    it('enforces department boundary by rejecting wrong department accounts', async () => {
      render(
        <MemoryRouter initialEntries={['/department/head/login?dept=kmc']}>
          <DepartmentAuthProvider>
            <Routes>
              <Route path="/department/head/login" element={<HodLoginPage />} />
            </Routes>
          </DepartmentAuthProvider>
        </MemoryRouter>
      );

      // Attempt to sign into KMC with KE head account
      fireEvent.change(screen.getByRole('textbox', { name: 'Username' }), {
        target: { value: 'electricity-01' },
      });
      fireEvent.change(screen.getByLabelText(/Access key \(local demo\)/i), {
        target: { value: getLocalDemoCredentials().staffPassword },
      });
      fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

      expect(
        await screen.findByText(/This staff account is not authorized for the selected department/i)
      ).toBeInTheDocument();
    });
  });

  describe('3. Dedicated Officer Sign-In Experience (OfficerLoginPage)', () => {
    it('renders centered mobile-friendly layout with Field Officer heading and compact form', () => {
      render(
        <MemoryRouter initialEntries={['/department/officer/login?dept=kmc']}>
          <DepartmentAuthProvider>
            <Routes>
              <Route path="/department/officer/login" element={<OfficerLoginPage />} />
            </Routes>
          </DepartmentAuthProvider>
        </MemoryRouter>
      );

      expect(screen.getByRole('heading', { name: /Field Officer/i })).toBeInTheDocument();
      expect(screen.getAllByText(/KARACHI METROPOLITAN CORPORATION/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(/Accounts are issued by your department head/i)).toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: 'Username' })).toBeInTheDocument();
      expect(screen.getByLabelText(/Access key \(local demo\)/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Sign In$/i })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /Department Head sign-in/i })).not.toBeInTheDocument();
    });

    it('enforces role separation by rejecting HOD credentials at Officer sign-in', async () => {
      render(
        <MemoryRouter initialEntries={['/department/officer/login?dept=kmc']}>
          <DepartmentAuthProvider>
            <Routes>
              <Route path="/department/officer/login" element={<OfficerLoginPage />} />
              <Route path="/department/officer" element={<h1>Officer Workspace Loaded</h1>} />
            </Routes>
          </DepartmentAuthProvider>
        </MemoryRouter>
      );

      fireEvent.change(screen.getByRole('textbox', { name: 'Username' }), {
        target: { value: 'roads-01' },
      });
      fireEvent.change(screen.getByLabelText(/Access key \(local demo\)/i), {
        target: { value: getLocalDemoCredentials().staffPassword },
      });
      fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

      expect(
        await screen.findByText(/This sign-in is for Field Officers/i)
      ).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /Open Department Head sign-in/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Officer Workspace Loaded' })).not.toBeInTheDocument();
    });

    it('successfully signs in officer account and routes to officer workspace', async () => {
      render(
        <MemoryRouter initialEntries={['/department/officer/login?dept=kmc']}>
          <DepartmentAuthProvider>
            <Routes>
              <Route path="/department/officer/login" element={<OfficerLoginPage />} />
              <Route path="/department/officer" element={<h1>Officer Workspace Loaded</h1>} />
            </Routes>
          </DepartmentAuthProvider>
        </MemoryRouter>
      );

      fireEvent.change(screen.getByRole('textbox', { name: 'Username' }), {
        target: { value: 'roads-02' },
      });
      fireEvent.change(screen.getByLabelText(/Access key \(local demo\)/i), {
        target: { value: getLocalDemoCredentials().staffPassword },
      });
      fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

      expect(await screen.findByRole('heading', { name: 'Officer Workspace Loaded' })).toBeInTheDocument();
    });
  });

  describe('4. Theme and Atmospheric Switching', () => {
    it('toggles light and dark mode with correct CSS classes and attributes', () => {
      render(
        <MemoryRouter initialEntries={['/department/head/login?dept=kmc']}>
          <DepartmentAuthProvider>
            <Routes>
              <Route path="/department/head/login" element={<HodLoginPage />} />
            </Routes>
          </DepartmentAuthProvider>
        </MemoryRouter>
      );

      const pageRoot = screen.getByTestId('hod-login-page');
      const toggleBtn = screen.getByTestId('hod-login-theme-toggle');

      const initialTheme = pageRoot.getAttribute('data-theme');
      fireEvent.click(toggleBtn);

      const nextTheme = pageRoot.getAttribute('data-theme');
      expect(nextTheme).not.toBe(initialTheme);
      if (nextTheme === 'light') {
        expect(pageRoot).toHaveClass('v20-light-mode');
      } else {
        expect(pageRoot).not.toHaveClass('v20-light-mode');
      }
    });
  });
});
