import { supabase } from '../../../lib/supabase';
import { staffAuthService } from '../../../services/staffAuthService';

export class StaffMfaSessionExpired extends Error {
  constructor() { super('Your sign-in session changed or expired. Sign in again to verify your authenticator.'); }
}

/** Check the pending identity against the authenticated user, not merely local metadata. */
export async function verifyStaffAuthenticator(factorId: string, code: string) {
  const expectedUserId = staffAuthService.getCurrentStaffSession()?.userId;
  if (!supabase || !expectedUserId || !factorId) throw new StaffMfaSessionExpired();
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
