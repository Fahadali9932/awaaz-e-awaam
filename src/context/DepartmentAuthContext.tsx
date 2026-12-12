import type { BotProof } from '../lib/botProof';
import React, { createContext, useContext, useState, useEffect, useRef, type ReactNode } from 'react';
import { type DepartmentId, type Department } from '../types';
import { KARACHI_DEPARTMENTS } from '../mocks/complaints';
import { staffAuthService } from '../services/staffAuthService';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { staffCookieSessionsEnabled,staffSessionApi,initialStaffCookieRole } from '../lib/staffSessionApi';

export interface DepartmentAuthSession {
  userId?: string;
  email?: string;
  username?: string;
  displayName?: string;
  departmentId: DepartmentId;
  departmentName: string;
  departmentCode: string;
  mustChangePassword?: boolean;
  authenticatedAt: string;
}

export interface DepartmentAuthContextType {
  departmentId: DepartmentId | null;
  departmentMeta: Department | null;
  availableDepartments: Department[];
  isAuthenticated: boolean;
  isCheckingSession: boolean;
  session: DepartmentAuthSession | null;
  clearMustChangePassword?: () => void;
  updateDisplayName?: (name: string) => Promise<{ success: boolean; error?: string }>;
  signIn: (deptId: DepartmentId, accessKey?: string) => { success: boolean; error?: string };
  signInWithCredentials: (
    identifier: string,
    passwordAttempt: string,
    expectedDeptId?: DepartmentId,
    botToken?:BotProof
  ) => Promise<{
    success: boolean;
    status: 'approved' | 'mfa_required' | 'pending' | 'rejected' | 'revoked' | 'not_found' | 'invalid_password' | 'wrong_department' | 'unavailable';
    rejectionReason?: string | null;
    error?: string;
  }>;
  completeMfaSignIn: () => Promise<{ success: boolean; error?: string }>;
  checkRevocationStatus: () => { authorized: boolean; reason?: string };
  signOut: () => void;
}

const VALID_DEPARTMENT_IDS: DepartmentId[] = [
  'kelectric',
  'sswmb',
  'ssgc',
  'kwsc',
  'kmc',
  'sbca',
];

const SESSION_STORAGE_KEY = 'awaaz_department_auth_session_v1';

export const DepartmentAuthContext = createContext<DepartmentAuthContextType | undefined>(
  undefined
);

export const DepartmentAuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [liveVerified, setLiveVerified] = useState(!isSupabaseConfigured() && !import.meta.env.PROD);
  const [isCheckingSession, setIsCheckingSession] = useState(isSupabaseConfigured());
  const verificationEpoch = useRef(0);
  const [pendingMfa, setPendingMfa] = useState<DepartmentAuthSession | null>(null);
  const [session, setSession] = useState<DepartmentAuthSession | null>(() => {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        const stored = sessionStorage.getItem(SESSION_STORAGE_KEY);
        if (stored) {
          const parsed: DepartmentAuthSession = JSON.parse(stored);
          if (parsed && VALID_DEPARTMENT_IDS.includes(parsed.departmentId)) {
            if (typeof window !== 'undefined' && window.localStorage && parsed.userId) {
              const localCustomName = localStorage.getItem(`awaaz_display_name_${parsed.userId}`);
              if (localCustomName !== null) {
                parsed.displayName = localCustomName;
              }
            }
            return parsed;
          }
        }
      }
    } catch {
      // Storage unavailable
    }
    return null;
  });

  // Verify real-time revocation on load or session change
  useEffect(() => {
    if (session?.userId) {
      const access = staffAuthService.checkCurrentStaffAccess(session.userId);
      if (!access.authorized && access.status === 'revoked') {
        signOut();
      }
    }
  }, [session]);

  const availableDepartments: Department[] = VALID_DEPARTMENT_IDS.map(
    (id) => KARACHI_DEPARTMENTS[id]
  ).filter(Boolean);

  const departmentId: DepartmentId | null = session ? session.departmentId : null;
  const departmentMeta: Department | null =
    departmentId && KARACHI_DEPARTMENTS[departmentId]
      ? KARACHI_DEPARTMENTS[departmentId]
      : null;

  const isAuthenticated = Boolean(session && session.departmentId && liveVerified);

  useEffect(() => {
    if (!isSupabaseConfigured() || !supabase) return;
    if (!session?.userId) { setIsCheckingSession(false); return; }
    let canceled = false;
    const epoch = verificationEpoch.current;
    const stale = () => canceled || verificationEpoch.current !== epoch;
    setIsCheckingSession(true);
    (async () => {
      try {
      if(staffCookieSessionsEnabled){const active=await staffSessionApi.current();if(stale())return;setLiveVerified(Boolean(active?.ready&&active.id===session.userId&&active.department===session.departmentId));setIsCheckingSession(false);return;}
      let auth = await supabase.auth.getUser();
      if (auth.error && (auth.error.name === 'AuthRetryableFetchError' || auth.error.status === 0 || (auth.error.status ?? 0) >= 500) && !stale()) {
        auth = await supabase.auth.getUser();
      }
      if (stale()) return;
      if (auth.error || !auth.data.user) {
        setLiveVerified(false);
        setIsCheckingSession(false);
        return;
      }
      if (session?.userId !== auth.data.user.id) { setLiveVerified(false); setIsCheckingSession(false); return; }
      const { data } = await supabase.from('department_memberships').select('id, must_change_password, staff_role')
        .eq('user_id', auth.data.user.id).eq('department_id', session.departmentId).eq('status','active').maybeSingle();
      const officerAccess = data?.staff_role === 'officer' ? await supabase.rpc('v16_staff_operational_access', {p_user:auth.data.user.id,p_department:session.departmentId,p_required_role:'officer'}) : null;
      const assurance = data?.staff_role === 'head' ? await supabase.auth.mfa.getAuthenticatorAssuranceLevel() : null;
      const permitted = data?.staff_role === 'officer' ? officerAccess?.data === true && !officerAccess.error : data?.staff_role === 'head' && !assurance?.error && assurance?.data?.currentLevel === 'aal2';
      if (!stale()) {
        if (permitted && data && Boolean(data.must_change_password) !== Boolean(session.mustChangePassword)) {
          const next = { ...session, mustChangePassword: Boolean(data.must_change_password) };
          setSession(next);
          try { sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
        }
        setLiveVerified(Boolean(permitted));
        setIsCheckingSession(false);
      }
      } catch {
        if (!stale()) { setLiveVerified(false); setIsCheckingSession(false); }
      }
    })();
    return () => { canceled = true; };
  }, [session?.userId,session?.departmentId]);

  const checkRevocationStatus = (): { authorized: boolean; reason?: string } => {
    if (!session?.userId) {
      return { authorized: isAuthenticated };
    }
    const access = staffAuthService.checkCurrentStaffAccess(session.userId);
    if (!access.authorized && access.status === 'revoked') {
      signOut();
      return { authorized: false, reason: access.reason };
    }
    return { authorized: true };
  };

  const signIn = (deptId: DepartmentId, _accessKey?: string): { success: boolean; error?: string } => {
    if (import.meta.env.PROD || isSupabaseConfigured()) return {success:false,error:'Live staff access requires invited email, password and authenticator verification.'};
    if (!VALID_DEPARTMENT_IDS.includes(deptId)) {
      return { success: false, error: 'Invalid department identifier.' };
    }

    const dept = KARACHI_DEPARTMENTS[deptId];
    const newSession: DepartmentAuthSession = {
      departmentId: deptId,
      departmentName: dept?.name || deptId,
      departmentCode: dept?.code || deptId.toUpperCase(),
      authenticatedAt: new Date().toISOString(),
    };

    setSession(newSession);
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(newSession));
      }
    } catch {
      // Ignore
    }

    return { success: true };
  };

  const signInWithCredentials = async (
    identifier: string,
    passwordAttempt: string,
    expectedDeptId?: DepartmentId,
    botToken?:BotProof
  ): Promise<{
    success: boolean;
    status: 'approved' | 'mfa_required' | 'pending' | 'rejected' | 'revoked' | 'not_found' | 'invalid_password' | 'wrong_department' | 'unavailable';
    rejectionReason?: string | null;
    error?: string;
  }> => {
    if (import.meta.env.PROD && !isSupabaseConfigured()) {
      return { success:false,status:'unavailable',error:'Secure department authentication is not configured.' };
    }
    // Supersede a pending restoration check before beginning a new sign-in.
    verificationEpoch.current++;
    setIsCheckingSession(false);
    setPendingMfa(null);
    setLiveVerified(false);
    // Live staff sign in with their unique invited email. Legacy demo usernames
    // are permitted only in the explicitly unconfigured local demonstration.
    let res =
      staffCookieSessionsEnabled&&isSupabaseConfigured()
        ? await staffAuthService.signInDepartmentStaffWithUsername(identifier,passwordAttempt,expectedDeptId,botToken)
        : isSupabaseConfigured() && identifier.includes('@')
        ? await staffAuthService.signInDepartmentStaff(identifier, passwordAttempt)
        : await staffAuthService.signInDepartmentStaffWithUsername(identifier, passwordAttempt, expectedDeptId);

    // Fallback to legacy email sign-in if not resolved as username and contains @
    if (
      !isSupabaseConfigured() && !res.success &&
      identifier.includes('@') &&
      (res.status === 'invalid_password' || res.status === 'not_found')
    ) {
      const emailRes = await staffAuthService.signInDepartmentStaff(identifier, passwordAttempt);
      res = emailRes;
    }

    if (res.success && res.session && res.session.departmentId) {
      const deptId = res.session.departmentId as DepartmentId;
      // The legacy email path is also required to obey the selected department.
      if (expectedDeptId && deptId !== expectedDeptId) {
        staffAuthService.signOutStaff();
        if (isSupabaseConfigured() && supabase) {
          await supabase.auth.signOut();
        }
        return {
          success: false,
          status: 'wrong_department',
          error: 'This staff account is not authorized for the selected department.',
        };
      }
      let resolvedDisplayName = (res.session as any).displayName || (res.session as any).fullName || res.session.username;
      if (typeof window !== 'undefined' && window.localStorage && res.session.userId) {
        const localCustomName = localStorage.getItem(`awaaz_display_name_${res.session.userId}`);
        if (localCustomName !== null) {
          resolvedDisplayName = localCustomName;
        }
      }
      const dept = KARACHI_DEPARTMENTS[deptId];
      const newSession: DepartmentAuthSession = {
        userId: res.session.userId,
        email: res.session.email,
        username: res.session.username,
        displayName: resolvedDisplayName,
        departmentId: deptId,
        departmentName: res.session.departmentName || dept?.name || deptId,
        departmentCode: res.session.departmentCode || dept?.code || deptId.toUpperCase(),
        mustChangePassword: Boolean(res.session.mustChangePassword),
        authenticatedAt: res.session.authenticatedAt,
      };

      if (staffCookieSessionsEnabled && initialStaffCookieRole === 'head' && isSupabaseConfigured()) {
        // The cookie gateway already checks the authenticated user, active
        // membership, scoped role, session validity and (when ready) AAL2.
        // Read that authoritative projection once, not via separate legacy
        // membership, assurance and factor-list requests.
        const epoch = verificationEpoch.current;
        const active = await staffSessionApi.current().catch(() => null);
        if (verificationEpoch.current !== epoch) return {success:false,status:'unavailable',error:'Sign-in session changed. Sign in again.'};
        if (!active || active.id !== newSession.userId || active.department !== deptId || active.role !== 'head') {
          staffAuthService.signOutStaff();
          await supabase?.auth.signOut();
          return {success:false,status:'unavailable',error:'Unable to verify staff authorization.'};
        }
        newSession.mustChangePassword = active.mustChangePassword === true;
        if (!active.ready || active.aal !== 'aal2') {
          setPendingMfa(newSession);
          setLiveVerified(false);
          return {success:false,status:'mfa_required',error:'Complete your authenticator verification to enter the department workspace.'};
        }
      } else if (isSupabaseConfigured() && supabase) {
        const membership = await supabase.from('department_memberships').select('staff_role').eq('user_id',newSession.userId).eq('department_id',deptId).eq('status','active').maybeSingle();
        if (membership.error || !membership.data || !['head','officer'].includes(membership.data.staff_role)) {
          await supabase.auth.signOut(); staffAuthService.signOutStaff();
          return {success:false,status:'unavailable',error:'Unable to verify staff authorization.'};
        }
        if (membership.data.staff_role === 'officer') {
          const access = await supabase.rpc('v16_staff_operational_access',{p_user:newSession.userId,p_department:deptId,p_required_role:'officer'});
          if (access.error || access.data !== true) {
            await supabase.auth.signOut(); staffAuthService.signOutStaff();
            return {success:false,status:'unavailable',error:'Officer access is unavailable. Contact your department head.'};
          }
          newSession.mustChangePassword = false;
          setPendingMfa(null);
        } else {
        const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (assurance.error || assurance.data?.currentLevel !== 'aal2') {
          setPendingMfa(newSession);
          setLiveVerified(false);
          return { success:false,status:'mfa_required',error:'Complete your authenticator verification to enter the department workspace.' };
        }
        }
      }

      verificationEpoch.current++;
      setSession(newSession);
      setLiveVerified(true);
      setIsCheckingSession(false);
      try {
        if (typeof window !== 'undefined' && window.sessionStorage) {
          sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(newSession));
        }
      } catch {
        // Ignore
      }

      return { success: true, status: 'approved' };
    }

    return {
      success: false,
      status: res.status,
      rejectionReason: res.rejectionReason,
      error: res.error,
    };
  };

  const completeMfaSignIn = async () => {
    if (!pendingMfa || !supabase) return { success:false,error:'Start staff sign-in again.' };
    if (staffCookieSessionsEnabled && initialStaffCookieRole === 'head' && isSupabaseConfigured()) {
      const epoch = verificationEpoch.current;
      const active = await staffSessionApi.current().catch(() => null);
      if (verificationEpoch.current !== epoch || !active || active.id !== pendingMfa.userId ||
          active.department !== pendingMfa.departmentId || active.role !== 'head' ||
          !active.ready || active.aal !== 'aal2') {
        return {success:false,error:'Authenticator verification is still required.'};
      }
      const updated = {...pendingMfa,mustChangePassword:active.mustChangePassword === true};
      verificationEpoch.current++;
      setSession(updated); setLiveVerified(true);
      try { sessionStorage.setItem(SESSION_STORAGE_KEY,JSON.stringify(updated)); } catch { /* in-memory session remains valid */ }
      setPendingMfa(null);
      setIsCheckingSession(false);
      return {success:true};
    }
    const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    const user = await supabase.auth.getUser();
    if (assurance.error || assurance.data?.currentLevel !== 'aal2' || user.data.user?.id !== pendingMfa.userId) {
      return { success:false,error:'Authenticator verification is still required.' };
    }
    const { data, error } = await supabase.from('department_memberships').select('id, must_change_password, staff_role')
      .eq('user_id',pendingMfa.userId).eq('department_id',pendingMfa.departmentId).eq('status','active').maybeSingle();
    if (error || !data || data.staff_role !== 'head') return { success:false,error:'Department head authorization could not be verified.' };
    const updated = { ...pendingMfa, mustChangePassword: Boolean(data.must_change_password) };
    verificationEpoch.current++;
    setSession(updated); setLiveVerified(true);
    try { sessionStorage.setItem(SESSION_STORAGE_KEY,JSON.stringify(updated)); } catch { /* in-memory session remains valid */ }
    setPendingMfa(null);
    setIsCheckingSession(false);
    return { success:true };
  };

  const clearMustChangePassword = () => {
    setSession((prev) => {
      if (!prev) return prev;
      const next = { ...prev, mustChangePassword: false };
      try {
        if (typeof window !== 'undefined' && window.sessionStorage) {
          sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
        }
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const updateDisplayName = async (name: string): Promise<{ success: boolean; error?: string }> => {
    const trimmed = name.trim();
    if (trimmed.length > 50) {
      return { success: false, error: 'Display name cannot exceed 50 characters.' };
    }
    setSession((prev) => {
      if (!prev) return prev;
      const next: DepartmentAuthSession = { ...prev, displayName: trimmed };
      try {
        if (typeof window !== 'undefined' && window.sessionStorage) {
          sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
        }
        if (typeof window !== 'undefined' && window.localStorage && prev.userId) {
          if (trimmed) {
            localStorage.setItem(`awaaz_display_name_${prev.userId}`, trimmed);
          } else {
            localStorage.removeItem(`awaaz_display_name_${prev.userId}`);
          }
        }
      } catch {
        // Storage unavailable
      }
      return next;
    });
    return { success: true };
  };

  const signOut = () => {
    verificationEpoch.current++;
    setIsCheckingSession(false);
    setSession(null);
    setPendingMfa(null);
    setLiveVerified(!isSupabaseConfigured() && !import.meta.env.PROD);
    if (isSupabaseConfigured()) void supabase?.auth.signOut();
    staffAuthService.signOutStaff();
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignore
    }
  };

  return (
    <DepartmentAuthContext.Provider
      value={{
        departmentId,
        departmentMeta,
        availableDepartments,
        isAuthenticated,
        isCheckingSession,
        session,
        clearMustChangePassword,
        updateDisplayName,
        signIn,
        signInWithCredentials,
        completeMfaSignIn,
        checkRevocationStatus,
        signOut,
      }}
    >
      {children}
    </DepartmentAuthContext.Provider>
  );
};

export const useDepartmentAuth = (): DepartmentAuthContextType => {
  const context = useContext(DepartmentAuthContext);
  if (!context) {
    return {
      departmentId: null,
      departmentMeta: null,
      availableDepartments: [],
      isAuthenticated: false,
      isCheckingSession: false,
      session: null,
      clearMustChangePassword: () => {},
      updateDisplayName: async () => ({ success: true }),
      signIn: () => ({ success: false, error: 'Provider not mounted' }),
      signInWithCredentials: async () => ({ success: false, status: 'unavailable', error: 'Provider not mounted' }),
      completeMfaSignIn: async () => ({ success: false, error: 'Provider not mounted' }),
      checkRevocationStatus: () => ({ authorized: false }),
      signOut: () => {},
    };
  }
  return context;
};
