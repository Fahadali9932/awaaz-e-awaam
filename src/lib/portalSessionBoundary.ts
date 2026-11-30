// Staff routes retain their original persistent Supabase client. Citizen routes
// in cookie mode never initialize a client capable of storing auth tokens.
export const citizenCookieSessionsEnabled=import.meta.env.VITE_CITIZEN_COOKIE_SESSIONS==='true';
export function isStaffPortalPath(pathname:string):boolean {
  return /^\/(?:admin|department)(?:\/|$)/.test(pathname);
}
export const initialStaffPortal=typeof window!=='undefined'&&isStaffPortalPath(window.location.pathname);
export const usePublicAnonymousClient=citizenCookieSessionsEnabled&&!initialStaffPortal;
export function requiresPortalReload(pathname:string):boolean {
  return citizenCookieSessionsEnabled&&isStaffPortalPath(pathname)!==initialStaffPortal;
}
