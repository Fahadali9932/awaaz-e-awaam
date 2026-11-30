import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { citizenCookieSessionsEnabled, citizenSessionApi, exchangeCitizenLink, subscribeCitizenSession } from '../../lib/citizenSessionApi';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';

type CitizenRequiredRouteProps = {
  children: React.ReactElement;
};

/** Prevents a public route from opening a live citizen workflow without a verified citizen role. */
export const CitizenRequiredRoute: React.FC<CitizenRequiredRouteProps> = ({ children }) => {
  const location = useLocation();
  const [state, setState] = useState<'checking' | 'authenticated' | 'unauthenticated' | 'wrong_portal'>('checking');
  const [notice, setNotice] = useState<string>('');

  useEffect(() => {
    let active = true;
    let sequence = 0;
    let deferredCheck: ReturnType<typeof setTimeout> | undefined;
    if (citizenCookieSessionsEnabled) {
      const code = new URLSearchParams(window.location.search).get('code');
      let initializing = true;
      const initialize = async () => {
        try {
          if (code) {
            await exchangeCitizenLink(code,'signup');
            if (!active) return;
            window.history.replaceState(window.history.state,'',window.location.pathname);
          }
          const user = await citizenSessionApi.current();
          if (active) setState(user ? 'authenticated' : 'unauthenticated');
        } catch {
          if (!active) return;
          if (code) {
            window.history.replaceState(window.history.state,'',window.location.pathname);
            setNotice('Open the verification link in the browser where you registered, or sign in after confirming your email.');
          } else setNotice('Secure session could not be verified. Please sign in again.');
          setState('unauthenticated');
        } finally { initializing=false; }
      };
      void initialize();
      const unsubscribe = subscribeCitizenSession(() => {
        if (initializing) return;
        const run = ++sequence;
        void citizenSessionApi.current().then(user => {
          if (active && run === sequence) setState(user ? 'authenticated' : 'unauthenticated');
        }).catch(() => { if (active && run === sequence) setState('unauthenticated'); });
      });
      return () => { active=false; unsubscribe(); };
    }
    const client = supabase;
    if (!isSupabaseConfigured() || !client) {
      if (active) {
        setNotice('Secure authentication service is currently unavailable. Please sign in once connected.');
        setState('unauthenticated');
      }
      return () => {
        active = false;
      };
    }

    const checkRole = async () => {
      const run = ++sequence;
      const isCurrent = () => active && run === sequence;
      try {
        const { data: sessionData } = await client.auth.getSession();
        const user = sessionData.session?.user;
        if (!user) {
          if (isCurrent()) setState('unauthenticated');
          return;
        }

        const { data: profile } = await client
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .maybeSingle();

        if (!isCurrent()) return;
        if (profile?.role === 'citizen') {
          setState('authenticated');
        } else if (profile?.role === 'department_staff') {
          // Department staff trying to enter citizen dashboard
          await client.auth.signOut();
          if (active) {
            setNotice('This is a department account. Please use the department sign-in page.');
            setState('wrong_portal');
          }
        } else {
          // Unassigned or invalid role
          if (isCurrent()) setState('unauthenticated');
        }
      } catch {
        if (isCurrent()) setState('unauthenticated');
      }
    };

    void checkRole();

    const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
      if (deferredCheck !== undefined) clearTimeout(deferredCheck);
      if (!session) {
        sequence++;
        if (active) setState('unauthenticated');
      } else {
        deferredCheck = setTimeout(() => { if (active) void checkRole(); }, 0);
      }
    });

    return () => {
      active = false;
      if (deferredCheck !== undefined) clearTimeout(deferredCheck);
      listener.subscription.unsubscribe();
    };
  }, []);

  if (state === 'checking') {
    return (
      <div className="p-8 text-center text-sm text-[#625D58]" role="status">
        Checking secure session…
      </div>
    );
  }
  if (state === 'wrong_portal') {
    return (
      <Navigate
        to="/login"
        replace
        state={{ error: notice || 'This is a department account. Please use the department sign-in page.' }}
      />
    );
  }
  if (state === 'unauthenticated') {
    return (
      <Navigate
        to="/login"
        replace
        state={{
          from: citizenCookieSessionsEnabled ? location.pathname : `${location.pathname}${location.search}`,
          error: notice || undefined,
        }}
      />
    );
  }
  return children;
};
