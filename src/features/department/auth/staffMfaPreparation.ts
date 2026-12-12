import { supabase } from '../../../lib/supabase';
import { staffCookieSessionsEnabled, initialStaffCookieRole, staffSessionApi } from '../../../lib/staffSessionApi';
import { staffAuthService } from '../../../services/staffAuthService';
import { fieldOperations, type StaffPosition } from '../services/fieldOperations';

export class StaffPortalRoleMismatch extends Error {
  constructor() { super('This account is not authorized for this staff portal.'); }
}

const usesServerCookieMfa = staffCookieSessionsEnabled && initialStaffCookieRole === 'head';

/** Normalize the SVG data URI returned by Supabase so browsers can render it reliably. */
export function normalizeAuthenticatorQrImage(value: string): string {
  const raw = value.trim();
  const isSvg = (source: string) => {
    const clean = source.replace(/^\uFEFF/,'').trimStart();
    const svgIndex = clean.search(/<svg[\s>]/i);
    if (svgIndex < 0 || svgIndex > 8192) return false;
    const prefix = clean.slice(0, svgIndex)
      .replace(/^\s*<\?xml\b[\s\S]*?\?>/i, '')
      .replace(/<!DOCTYPE[^>]*>/i, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .trim();
    return prefix === '';
  };

  if (isSvg(raw)) {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(raw);
  }

  const comma = raw.indexOf(',');
  if (comma > 0) {
    const metadata = raw.slice(0, comma);
    const payload = raw.slice(comma + 1);

    if (/^data:image\/svg\+xml(?:;[^,]*)?$/i.test(metadata)) {
      if (/;base64(?:;|$)/i.test(metadata)) return raw;
      let decoded = payload;
      try { decoded = decodeURIComponent(payload); } catch { /* Supabase may return unescaped SVG. */ }
      const svg = decoded.trim();
      if (isSvg(svg)) {
        return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      }
    }

    if (/^data:image\/(?:png|jpe?g|webp|gif);base64$/i.test(metadata)) return raw;
  }

  throw new Error('The authenticator returned an invalid QR image. Please generate a fresh code.');
}

/** Confirm the signed-in identity and selected department before touching MFA. */
export async function assertStaffPortalIdentity(departmentId: string, expectedRole: StaffPosition): Promise<void> {
  const expectedUser = staffAuthService.getCurrentStaffSession();
  if (!supabase || !expectedUser?.userId || expectedUser.departmentId !== departmentId) {
    throw new StaffPortalRoleMismatch();
  }

  if (usesServerCookieMfa) {
    // Cookie mode keeps provider tokens server-side. Never use a possibly stale
    // browser Supabase session for a different user's authenticator.
    const active = await staffSessionApi.current();
    if (!active || active.id !== expectedUser.userId ||
        active.department !== departmentId || active.role !== expectedRole) {
      throw new StaffPortalRoleMismatch();
    }
    return;
  }

  const { data, error } = await supabase.auth.getUser();
  if (error || data.user?.id !== expectedUser.userId) {
    throw new Error('Your sign-in session could not be verified. Sign in again.');
  }
  const role = await fieldOperations.getMyRole(departmentId, data.user.id);
  if (role !== expectedRole) throw new StaffPortalRoleMismatch();
}

async function listStaffTotpFactors() {
  if (usesServerCookieMfa) {
    const data = await staffSessionApi.factors();
    if (!data || !Array.isArray(data.totp)) {
      throw new Error('Authenticator verification is unavailable. Sign in again.');
    }
    return data.totp;
  }

  if (!supabase) throw new Error('Authenticator verification is unavailable.');
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error || !data) throw new Error('Authenticator verification is unavailable. Sign in again.');
  return data.totp;
}

export async function prepareStaffMfa(departmentId: string, expectedRole: StaffPosition) {
  await assertStaffPortalIdentity(departmentId, expectedRole);
  const totp = await listStaffTotpFactors();
  const verified = totp.find(f => f.status === 'verified');
  return verified ? { stage: 'challenge' as const, factorId: verified.id } : { stage: 'setup' as const };
}

/** Never create a new factor if an existing verified authenticator is present. */
export async function enrollStaffAuthenticator(departmentId: string, expectedRole: StaffPosition) {
  await assertStaffPortalIdentity(departmentId, expectedRole);
  const totp = await listStaffTotpFactors();
  const verified = totp.find(f => f.status === 'verified');
  if (verified) return { stage: 'challenge' as const, factorId: verified.id };

  if (usesServerCookieMfa) {
    // The server resolves the provider token from this HOD's HttpOnly session,
    // cleans up only abandoned unverified factors, and normalizes the QR image.
    const enrollment = await staffSessionApi.enroll();
    if (!enrollment?.id || !enrollment.totp?.qr_code) {
      throw new Error('Unable to set up your authenticator. Please retry.');
    }
    return {
      stage: 'enroll' as const,
      factorId: enrollment.id,
      qr: normalizeAuthenticatorQrImage(enrollment.totp.qr_code),
    };
  }

  if (!supabase) throw new Error('Authenticator verification is unavailable.');
  const enrollment = await supabase.auth.mfa.enroll({ factorType: 'totp', issuer: 'Awaaz-e-Awam' });
  if (enrollment.error || !enrollment.data?.totp.qr_code) {
    throw new Error('Unable to set up your authenticator. Contact your administrator if the issue persists.');
  }
  // The raw TOTP secret is deliberately never returned or rendered.
  return {
    stage: 'enroll' as const,
    factorId: enrollment.data.id,
    qr: normalizeAuthenticatorQrImage(enrollment.data.totp.qr_code),
  };
}
