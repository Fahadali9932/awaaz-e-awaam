import type { BotProof } from '../lib/botProof';
import React, { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { staffAuthService, type AdminSession } from '../services/staffAuthService';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  beginAdminSignIn,
  verifyStaffSession,
  enrollStaffTotp,
  getStaffTotpFactors,
  verifyStaffTotp,
  endLiveStaffSession,
  type StaffLoginState,
} from '../services/v25StaffSession';

export interface AdminAuthContextType {
  adminSession: AdminSession | null;
  isAuthenticated: boolean;
  isCheckingSession?: boolean;
  loginFlowState: StaffLoginState | null;
  signIn: (email: string, password: string,botToken?:BotProof) => Promise<{
    success: boolean;
    status?: 'approved' | 'mfa_required' | 'error';
    error?: string;
    loginState?: StaffLoginState;
  }>;
  submitMfaCode: (factorId: string, code: string) => Promise<{
    success: boolean;
    status?: 'approved' | 'mfa_required' | 'error';
    error?: string;
    loginState?: StaffLoginState;
  }>;
  enrollMfa: () => Promise<{ factorId: string; qrCode: string; secret: string }>;
  getMfaFactors: () => Promise<Array<{ id: string; friendlyName?: string }>>;
  cancelLoginFlow: () => Promise<void>;
  signOut: () => void;
}

export const AdminAuthContext = createContext<AdminAuthContextType | undefined>(undefined);
const demoAllowed = () => import.meta.env.DEV || import.meta.env.MODE === 'test';

export const AdminAuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [adminSession, setAdminSession] = useState<AdminSession | null>(() => {
    return !isSupabaseConfigured() && demoAllowed() ? staffAuthService.getCurrentAdminSession() : null;
  });
  const [loginFlowState, setLoginFlowState] = useState<StaffLoginState | null>(null);
  const [isCheckingSession, setIsCheckingSession] = useState(isSupabaseConfigured());

  // Recover only a genuine Supabase session, never an admin object from sessionStorage.
  // The citizen and department providers share this client, so a non-admin identity
  // is not signed out here; it is simply not an authorized administrator.
  useEffect(() => {
    if (!isSupabaseConfigured() || !supabase) {
      setIsCheckingSession(false);
      return;
    }
    let active = true;
    let sequence = 0;
    const reverify = async () => {
      const run = ++sequence;
      setIsCheckingSession(true);
      try {
        const {data,error} = await supabase!.auth.getUser();
        if (error || !data.user) throw new Error('No authenticated identity.');
        const result = await verifyStaffSession(supabase!, 'main_admin');
        if (!active || run !== sequence) return;
        if (result.state !== 'ready' || result.userId !== data.user.id) {
          setAdminSession(null);
          return;
        }
        setAdminSession({userId: result.userId, email: data.user.email || '',
          fullName: 'Main Administrator', role: 'main_admin', authenticatedAt: new Date().toISOString()});
      } catch {
        if (active && run === sequence) setAdminSession(null);
      } finally {
        if (active && run === sequence) setIsCheckingSession(false);
      }
    };
    void reverify();
    const {data:listener}=supabase.auth.onAuthStateChange((event,s)=>{
      if(event==='SIGNED_OUT'||(!s&&event==='INITIAL_SESSION')){
        ++sequence;
        if(active){setAdminSession(null);setLoginFlowState(null);setIsCheckingSession(false);}
      }else if(event==='SIGNED_IN'||event==='TOKEN_REFRESHED'||event==='USER_UPDATED'){
        setIsCheckingSession(true);
        setTimeout(()=>{if(active)void reverify();},0);
      }
    });
    return()=>{active=false;listener.subscription.unsubscribe();};
  },[]);

  const signIn = async (email: string, password: string,botToken?:BotProof) => {
    if (isSupabaseConfigured() && supabase) {
      setAdminSession(null);
      try {
        const state = await beginAdminSignIn(supabase, email, password,botToken);
        setLoginFlowState(state);

        if (state.state === 'ready') {
          const session: AdminSession = {
            userId: state.userId,
            email: email.trim(),
            fullName: 'Main Administrator',
            role: 'main_admin',
            authenticatedAt: new Date().toISOString(),
          };
          setAdminSession(session);
          return { success: true, status: 'approved' as const, loginState: state };
        } else if (state.state === 'mfa_required') {
          return { success: false, status: 'mfa_required' as const, loginState: state };
        }
        return { success: false, status: 'error' as const, error: 'Administrator access verification failed.' };
      } catch (err: unknown) {
        setLoginFlowState(null);
        const msg = err instanceof Error ? err.message : 'Administrator authentication failed.';
        return {
          success: false,
          status: 'error' as const,
          error: msg.includes('access verification')
            ? 'Invalid administrator credentials, unverified role, or access restricted.'
            : msg,
        };
      }
    }

    // Never grant mock administrator access to an unconfigured production build.
    if (!demoAllowed()) return { success: false, status: 'error' as const, error: 'Authentication service unavailable.' };
    const res = await staffAuthService.signInMainAdmin(email, password);
    if (res.success && res.session) {
      setAdminSession(res.session);
      return { success: true, status: 'approved' as const };
    }
    return { success: false, status: 'error' as const, error: res.error || 'Administrator authentication failed.' };
  };

  const submitMfaCode = async (factorId: string, code: string) => {
    if (isSupabaseConfigured() && supabase) {
      try {
        const state = await verifyStaffTotp(supabase, factorId, code, 'main_admin');
        setLoginFlowState(state);

        if (state.state === 'ready') {
          const session: AdminSession = {
            userId: state.userId,
            email: (await supabase.auth.getUser()).data.user?.email || '',
            fullName: 'Main Administrator',
            role: 'main_admin',
            authenticatedAt: new Date().toISOString(),
          };
          setAdminSession(session);
          return { success: true, status: 'approved' as const, loginState: state };
        }
        return { success: false, status: state.state as any, loginState: state };
      } catch (err: unknown) {
        return {
          success: false,
          status: 'error' as const,
          error: 'Invalid or expired 6-digit MFA code. Please try again.',
        };
      }
    }

    // Offline mock
    if (demoAllowed() && /^\d{6}$/.test(code.trim())) {
      const readyState: StaffLoginState = {
        state: 'ready',
        userId: adminSession?.userId || 'mock-admin',
        role: 'main_admin',
      };
      setLoginFlowState(readyState);
      return { success: true, status: 'approved' as const, loginState: readyState };
    }
    return { success: false, status: 'error' as const, error: 'Invalid verification code.' };
  };

  const enrollMfa = async () => {
    if (isSupabaseConfigured() && supabase) {
      return await enrollStaffTotp(supabase);
    }
    return {
      factorId: 'mock-admin-factor',
      qrCode: 'data:image/png;base64,mockAdminQR',
      secret: 'ADMINMOCKSECRETKEY12345678',
    };
  };

  const getMfaFactors = async () => {
    if (isSupabaseConfigured() && supabase) {
      return await getStaffTotpFactors(supabase);
    }
    return [];
  };

  const cancelLoginFlow = async () => {
    setLoginFlowState(null);
    setAdminSession(null);
    if (isSupabaseConfigured() && supabase) {
      try {
        await endLiveStaffSession(supabase);
      } catch {}
    }
  };

  const signOut = () => {
    if (isSupabaseConfigured() && supabase) {
      endLiveStaffSession(supabase).catch(() => {});
    }
    staffAuthService.signOutAdmin();
    setAdminSession(null);
    setLoginFlowState(null);
    setIsCheckingSession(false);
  };

  return (
    <AdminAuthContext.Provider
      value={{
        adminSession,
        isAuthenticated: Boolean(adminSession && adminSession.role === 'main_admin' && !isCheckingSession && (isSupabaseConfigured() || demoAllowed())),
        isCheckingSession,
        loginFlowState,
        signIn,
        submitMfaCode,
        enrollMfa,
        getMfaFactors,
        cancelLoginFlow,
        signOut,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
};

export const useAdminAuth = (): AdminAuthContextType => {
  const context = useContext(AdminAuthContext);
  if (!context) {
    if (isSupabaseConfigured() || !demoAllowed()) throw new Error('AdminAuthProvider is required for live administrator access.');
    return {
      adminSession: staffAuthService.getCurrentAdminSession(),
      isAuthenticated: Boolean(staffAuthService.getCurrentAdminSession()?.role === 'main_admin'),
      loginFlowState: null,
      signIn: async (email, password) => {
        const res = await staffAuthService.signInMainAdmin(email, password);
        return { success: res.success, status: res.success ? 'approved' : 'error', error: res.error };
      },
      submitMfaCode: async () => ({ success: true, status: 'approved' }),
      enrollMfa: async () => ({ factorId: 'mock', qrCode: '', secret: '' }),
      getMfaFactors: async () => [],
      cancelLoginFlow: async () => {},
      signOut: () => staffAuthService.signOutAdmin(),
    };
  }
  return context;
};
