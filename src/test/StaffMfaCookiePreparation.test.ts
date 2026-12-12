import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  current: vi.fn(),
  factors: vi.fn(),
  enroll: vi.fn(),
  getUser: vi.fn(),
  listFactors: vi.fn(),
  directEnroll: vi.fn(),
  getMyRole: vi.fn(),
  getCurrentStaffSession: vi.fn(),
}));

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getUser: mocks.getUser,
      mfa: { listFactors: mocks.listFactors, enroll: mocks.directEnroll },
    },
  },
}));
vi.mock('../lib/staffSessionApi', () => ({
  staffCookieSessionsEnabled: true,
  initialStaffCookieRole: 'head',
  staffSessionApi: {
    current: mocks.current,
    factors: mocks.factors,
    enroll: mocks.enroll,
  },
}));
vi.mock('../services/staffAuthService', () => ({
  staffAuthService: { getCurrentStaffSession: mocks.getCurrentStaffSession },
}));
vi.mock('../features/department/services/fieldOperations', () => ({
  fieldOperations: { getMyRole: mocks.getMyRole },
}));

import {
  prepareStaffMfa,
  enrollStaffAuthenticator,
  normalizeAuthenticatorQrImage,
  StaffPortalRoleMismatch,
} from '../features/department/auth/staffMfaPreparation';

describe('HOD cookie-session MFA preparation', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getCurrentStaffSession.mockReturnValue({ userId: 'staff-a', departmentId: 'kmc' });
    mocks.current.mockResolvedValue({ id: 'staff-a', department: 'kmc', role: 'head', aal: 'aal1', ready: false });
    mocks.factors.mockResolvedValue({ all: [], totp: [], phone: [], webauthn: [] });
  });

  it('lists factors through the HttpOnly server session, not a browser Supabase session', async () => {
    await expect(prepareStaffMfa('kmc', 'head')).resolves.toEqual({ stage: 'setup' });
    expect(mocks.current).toHaveBeenCalledOnce();
    expect(mocks.factors).toHaveBeenCalledOnce();
    expect(mocks.getUser).not.toHaveBeenCalled();
    expect(mocks.listFactors).not.toHaveBeenCalled();
  });

  it('enrolls against the same server-side HOD identity and normalizes the QR image', async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><path fill="#fff"/></svg>';
    mocks.enroll.mockResolvedValue({
      id: 'factor-a',
      type: 'totp',
      totp: { qr_code: 'data:image/svg+xml;utf8,' + svg, secret: 'synthetic-only-secret', uri: 'otpauth://totp/test' },
    });

    await expect(enrollStaffAuthenticator('kmc', 'head')).resolves.toEqual({
      stage: 'enroll',
      factorId: 'factor-a',
      qr: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg),
    });
    expect(mocks.enroll).toHaveBeenCalledOnce();
    expect(mocks.getUser).not.toHaveBeenCalled();
    expect(mocks.listFactors).not.toHaveBeenCalled();
    expect(mocks.directEnroll).not.toHaveBeenCalled();
  });

  it('keeps an existing verified authenticator on the challenge path', async () => {
    mocks.factors.mockResolvedValue({
      all: [{ id: 'factor-existing', status: 'verified' }],
      totp: [{ id: 'factor-existing', status: 'verified' }],
      phone: [],
      webauthn: [],
    });

    await expect(prepareStaffMfa('kmc', 'head')).resolves.toEqual({
      stage: 'challenge',
      factorId: 'factor-existing',
    });
    await expect(enrollStaffAuthenticator('kmc', 'head')).resolves.toEqual({
      stage: 'challenge',
      factorId: 'factor-existing',
    });
    expect(mocks.enroll).not.toHaveBeenCalled();
    expect(mocks.directEnroll).not.toHaveBeenCalled();
  });

  it('rejects a cookie belonging to a different user, department, or role before factor access', async () => {
    mocks.current.mockResolvedValue({ id: 'staff-b', department: 'kmc', role: 'head', aal: 'aal1', ready: false });
    await expect(prepareStaffMfa('kmc', 'head')).rejects.toBeInstanceOf(StaffPortalRoleMismatch);
    expect(mocks.factors).not.toHaveBeenCalled();

    mocks.current.mockResolvedValue({ id: 'staff-a', department: 'kwsc', role: 'head', aal: 'aal1', ready: false });
    await expect(enrollStaffAuthenticator('kmc', 'head')).rejects.toBeInstanceOf(StaffPortalRoleMismatch);
    expect(mocks.enroll).not.toHaveBeenCalled();
  });

  it('rejects QR payloads that cannot be rendered instead of displaying a broken image', () => {
    expect(() => normalizeAuthenticatorQrImage('not-an-image')).toThrow(/invalid QR image/i);
  });
});
