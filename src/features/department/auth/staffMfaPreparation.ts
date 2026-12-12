import { supabase } from '../../../lib/supabase';
import { staffCookieSessionsEnabled, initialStaffCookieRole, staffSessionApi } from '../../../lib/staffSessionApi';
import { staffAuthService } from '../../../services/staffAuthService';
import { fieldOperations, type StaffPosition } from '../services/fieldOperations';

export class StaffPortalRoleMismatch extends Error {
  constructor() { super('This account is not authorized for this staff portal.'); }
}

/** Called only after password authentication, before any MFA factor is listed or created. */
export async function assertStaffPortalIdentity(departmentId: string, expectedRole: StaffPosition) {
  const expectedUser = staffAuthService.getCurrentStaffSession();
  if (!supabase || !expectedUser?.userId || expectedUser.departmentId !== departmentId) {
    throw new StaffPortalRoleMismatch();
  }
  if (staffCookieSessionsEnabled && initialStaffCookieRole === 'head') {
    const active = await staffSessionApi.current();
    if (!active || active.id !== expectedUser.userId) throw new Error('Your sign-in session could not be verified. Sign in again.');
    if (active.department !== departmentId || active.role !== expectedRole) throw new StaffPortalRoleMismatch();
    return supabase;
  }
  const { data, error } = await supabase.auth.getUser();
  if (error || data.user?.id !== expectedUser.userId) throw new Error('Your sign-in session could not be verified. Sign in again.');
  const role = await fieldOperations.getMyRole(departmentId, data.user.id);
  if (role !== expectedRole) throw new StaffPortalRoleMismatch();
  return supabase;
}

export async function prepareStaffMfa(departmentId: string, expectedRole: StaffPosition) {
  const client = await assertStaffPortalIdentity(departmentId, expectedRole);
  const { data, error } = await client.auth.mfa.listFactors();
  if (error || !data) throw new Error('Authenticator verification is unavailable. Sign in again.');
  const verified = data.totp.find(f => f.status === 'verified');
  return verified ? { stage: 'challenge' as const, factorId: verified.id } : { stage: 'setup' as const };
}

/** Never create a new factor if an existing verified authenticator is present. */
export async function enrollStaffAuthenticator(departmentId: string, expectedRole: StaffPosition) {
  const client = await assertStaffPortalIdentity(departmentId, expectedRole);
  const { data, error } = await client.auth.mfa.listFactors();
  if (error || !data) throw new Error('Authenticator verification is unavailable.');
  const verified = data.totp.find(f => f.status === 'verified');
  if (verified) return { stage: 'challenge' as const, factorId: verified.id };
  const enrollment = await client.auth.mfa.enroll({ factorType: 'totp', issuer: 'Awaaz-e-Awam' });
  if (enrollment.error || !enrollment.data?.totp.qr_code) throw new Error('Unable to set up your authenticator. Contact your administrator if the issue persists.');
  // The raw TOTP secret is deliberately never returned or rendered.
  return { stage: 'enroll' as const, factorId: enrollment.data.id, qr: enrollment.data.totp.qr_code };
}
