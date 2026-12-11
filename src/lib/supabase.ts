import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { citizenCookieSessionsEnabled } from './portalSessionBoundary';
import { createCookieCitizenClient } from './cookieCitizenClient';
import { createCookieStaffClient } from './cookieStaffClient';
import { staffCookieSessionsEnabled } from './staffSessionApi';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// The cookie client only uses the SDK to encode queries. Its fetch bridge
// removes Authorization and apikey before the same-origin gateway request.
// A real provider credential is required only by the direct staff/legacy client.
const citizenGatewayConfigured = (): boolean =>
  citizenCookieSessionsEnabled && typeof window !== 'undefined' &&
  staffPortalScope(window.location.pathname) === null &&
  supabaseUrl === 'https://jvbulmmdwovtgaxojxhn.supabase.co';

export const isSupabaseConfigured = (): boolean => {
  const isTest = import.meta.env.MODE === 'test';
  const liveTestRequested = Boolean((globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env?.TEST_LIVE_SUPABASE);
  if (isTest && !liveTestRequested) {
    return false;
  }
  if (citizenGatewayConfigured()) return true;
  if(staffCookieSessionsEnabled&&typeof window!=='undefined'&&staffPortalScope(window.location.pathname)!==null&&supabaseUrl==='https://jvbulmmdwovtgaxojxhn.supabase.co')return true;
  const url = import.meta.env.VITE_SUPABASE_URL || supabaseUrl;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || supabaseAnonKey;
  return Boolean(
    url &&
      typeof url === 'string' &&
      url.trim().length > 0 &&
      !url.includes('placeholder') &&
      !url.includes('your-project') &&
      anonKey &&
      typeof anonKey === 'string' &&
      anonKey.trim().length > 0 &&
      !anonKey.includes('placeholder') &&
      !anonKey.includes('your-anon-key')
  );
};

/** Staff and administrator sessions are scoped to their portal and browser tab. Citizen persistence is unchanged. */
export function staffPortalScope(pathname: string): 'head' | 'officer' | 'department' | 'admin' | null {
  if (/^\/admin(?:\/|$)/.test(pathname)) return 'admin';
  if (/^\/department\/head(?:\/|$)/.test(pathname)) return 'head';
  if (/^\/department\/officer(?:\/|$)/.test(pathname)) return 'officer';
  if (/^\/department(?:\/|$)/.test(pathname)) return 'department';
  return null;
}

export const initialStaffPortalScope = typeof window !== 'undefined' ? staffPortalScope(window.location.pathname) : null;

export function staffAuthStorage(scope: NonNullable<ReturnType<typeof staffPortalScope>>) {
  // Keep a stable, unique namespace through refreshes. Separate namespaces also prevent
  // Supabase BroadcastChannel from synchronizing different staff portals.
  const tabKey = 'awaaz_staff_auth_tab_' + scope;
  const storage = window.sessionStorage;
  let tab = storage.getItem(tabKey);
  if (!tab) { tab = crypto.randomUUID(); storage.setItem(tabKey, tab); }
  return { storage, storageKey: 'awaaz-staff-' + scope + '-' + tab, detectSessionInUrl: false };
}

export const supabase: SupabaseClient | null = isSupabaseConfigured()
  ? citizenCookieSessionsEnabled && !initialStaffPortalScope && typeof window !== 'undefined'
    ? createCookieCitizenClient(supabaseUrl,'cookie-gateway-transport-only')
    : staffCookieSessionsEnabled&&initialStaffPortalScope&&typeof window!=='undefined'
      ? createCookieStaffClient(supabaseUrl)
      : createClient(supabaseUrl, supabaseAnonKey, initialStaffPortalScope ? { auth: staffAuthStorage(initialStaffPortalScope) } : (citizenCookieSessionsEnabled ? {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}} : undefined))
  : null;
