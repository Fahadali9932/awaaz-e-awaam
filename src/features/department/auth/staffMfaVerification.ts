import { supabase } from '../../../lib/supabase';
import { staffCookieSessionsEnabled, initialStaffCookieRole, staffSessionApi, StaffApiError } from '../../../lib/staffSessionApi';
import { staffAuthService } from '../../../services/staffAuthService';

export class StaffMfaSessionExpired extends Error {
  constructor() { super('Your sign-in session changed or expired. Sign in again to verify your authenticator.'); }
}

/** Check the pending identity against the authenticated user, not merely local metadata. */
export async function verifyStaffAuthenticator(factorId: string, code: string) {
  const expectedStaff = staffAuthService.getCurrentStaffSession();
  const expectedUserId = expectedStaff?.userId;
  if (!supabase || !expectedUserId || !factorId) throw new StaffMfaSessionExpired();
  if (staffCookieSessionsEnabled && initialStaffCookieRole === 'head') {
    // A fresh scoped server view replaces two identical cookie-session reads.
    // Challenge and verification still authorize the session independently;
    // verify returns the gateway's post-rotation, provider-validated view.
    const active = await staffSessionApi.current();
    if (!active || active.id !== expectedUserId || active.department !== expectedStaff?.departmentId || active.role !== 'head') throw new StaffMfaSessionExpired();
    try {
      const challenge = await staffSessionApi.challenge(factorId);
      const verified = await staffSessionApi.verify(factorId, challenge.id, code);
      if (verified.id !== expectedUserId || verified.department !== expectedStaff?.departmentId ||
          verified.role !== 'head' || !verified.ready || verified.aal !== 'aal2') throw new StaffMfaSessionExpired();
    } catch (error) {
      if (error instanceof StaffApiError && (error.status === 401 || /bearer|session.*expired/i.test(error.message))) throw new StaffMfaSessionExpired();
      throw error;
    }
    return;
  }
  const session = await supabase.auth.getSession();
  if (session.error || session.data.session?.user.id !== expectedUserId) throw new StaffMfaSessionExpired();
  const user = await supabase.auth.getUser();
  if (user.error || user.data.user?.id !== expectedUserId) throw new StaffMfaSessionExpired();
  const challenge = await supabase.auth.mfa.challenge({ factorId });
  if (challenge.error) {
    if (challenge.error.status === 401 || /bearer|session.*expired/i.test(challenge.error.message)) throw new StaffMfaSessionExpired();
    throw challenge.error;
  }
  const verified = await supabase.auth.mfa.verify({ factorId, challengeId: challenge.data.id, code });
  if (verified.error) {
    if (verified.error.status === 401 || /bearer|session.*expired/i.test(verified.error.message)) throw new StaffMfaSessionExpired();
    throw verified.error;
  }
  const current = await supabase.auth.getUser();
  if (current.error || current.data.user?.id !== expectedUserId) throw new StaffMfaSessionExpired();
}
