import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  getUser: vi.fn(), listFactors: vi.fn(), enroll: vi.fn(), getMyRole: vi.fn(), getCurrentStaffSession: vi.fn(),
}));
vi.mock('../lib/supabase', () => ({ supabase: { auth: { getUser: mocks.getUser, mfa: { listFactors: mocks.listFactors, enroll: mocks.enroll } } } }));
vi.mock('../services/staffAuthService', () => ({ staffAuthService: { getCurrentStaffSession: mocks.getCurrentStaffSession } }));
vi.mock('../features/department/services/fieldOperations', () => ({ fieldOperations: { getMyRole: mocks.getMyRole } }));
import { prepareStaffMfa, enrollStaffAuthenticator, StaffPortalRoleMismatch } from '../features/department/auth/staffMfaPreparation';

describe('Staff MFA portal boundary', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getCurrentStaffSession.mockReturnValue({userId:'staff-a',departmentId:'kmc'});
    mocks.getUser.mockResolvedValue({data:{user:{id:'staff-a'}},error:null});
    mocks.getMyRole.mockResolvedValue('officer');
    mocks.listFactors.mockResolvedValue({data:{totp:[]},error:null});
  });
  it('rejects officer credentials at the head portal before any MFA call', async () => {
    await expect(prepareStaffMfa('kmc','head')).rejects.toBeInstanceOf(StaffPortalRoleMismatch);
    expect(mocks.listFactors).not.toHaveBeenCalled(); expect(mocks.enroll).not.toHaveBeenCalled();
  });
  it('rejects head credentials at the officer portal before any MFA call', async () => {
    mocks.getMyRole.mockResolvedValue('head');
    await expect(prepareStaffMfa('kmc','officer')).rejects.toBeInstanceOf(StaffPortalRoleMismatch);
    expect(mocks.listFactors).not.toHaveBeenCalled();
  });
  it('rejects a stale session or wrong department', async () => {
    await expect(prepareStaffMfa('kwsc','officer')).rejects.toBeInstanceOf(StaffPortalRoleMismatch);
    mocks.getUser.mockResolvedValue({data:{user:{id:'staff-b'}},error:null});
    await expect(prepareStaffMfa('kmc','officer')).rejects.toThrow(/session/);
    expect(mocks.listFactors).not.toHaveBeenCalled();
  });
  it('only prompts for the code when a verified factor exists', async () => {
    mocks.listFactors.mockResolvedValue({data:{totp:[{id:'verified-factor',status:'verified'}]},error:null});
    expect(await prepareStaffMfa('kmc','officer')).toEqual({stage:'challenge',factorId:'verified-factor'});
    expect(await enrollStaffAuthenticator('kmc','officer')).toEqual({stage:'challenge',factorId:'verified-factor'});
    expect(mocks.enroll).not.toHaveBeenCalled();
  });
  it('requires explicit setup for first enrollment and does not return the raw seed', async () => {
    expect(await prepareStaffMfa('kmc','officer')).toEqual({stage:'setup'});
    expect(mocks.enroll).not.toHaveBeenCalled();
    const svg='<svg xmlns="http://www.w3.org/2000/svg"><path fill="#111111" d="M0 0"/></svg>';
    mocks.enroll.mockResolvedValue({data:{id:'new-factor',totp:{qr_code:svg,secret:'test-only-secret'}},error:null});
    expect(await enrollStaffAuthenticator('kmc','officer')).toEqual({stage:'enroll',factorId:'new-factor',qr:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)});
  });
  it('does not permit enrollment after a role change or a factor lookup failure', async () => {
    mocks.getMyRole.mockResolvedValueOnce('head');
    await expect(enrollStaffAuthenticator('kmc','officer')).rejects.toBeInstanceOf(StaffPortalRoleMismatch);
    mocks.listFactors.mockResolvedValue({data:null,error:{message:'unavailable'}});
    await expect(prepareStaffMfa('kmc','officer')).rejects.toThrow(/unavailable/);
    expect(mocks.enroll).not.toHaveBeenCalled();
  });
});
