import React, { useEffect, useRef, useState } from 'react';
import { CitizenNotice, retryClass } from '../../components/citizen/CitizenNotice';
import { useLanguage } from '../../context/LanguageContext';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';

import { citizenCookieSessionsEnabled, exchangeCitizenLink } from '../../lib/citizenSessionApi';
import {useCitizenWorkspaceSession,CitizenWorkspaceSkeleton} from './CitizenWorkspaceSession';

type CitizenRequiredRouteProps = {
  children: React.ReactElement;
};

/** Prevents a public route from opening a live citizen workflow without a verified citizen role. */
const LegacyCitizenRequiredRoute: React.FC<CitizenRequiredRouteProps> = ({ children }) => {
  const location = useLocation();
  const { isRTL } = useLanguage();
  const [retry, setRetry] = useState(0);
  const hadSession = useRef(false);
  const [state, setState] = useState<'checking' | 'authenticated' | 'unauthenticated' | 'wrong_portal' | 'unavailable'>('checking');
  const [notice, setNotice] = useState<string>('');

  useEffect(() => {
    setState('checking');
    let active = true;
    let sequence = 0;
    let deferredCheck: ReturnType<typeof setTimeout> | undefined;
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
        const { data: sessionData, error: sessionError } = await client.auth.getSession();
        if (sessionError) throw sessionError;
        const user = sessionData.session?.user;
        if (!user) {
          if (isCurrent()) setState('unauthenticated');
          return;
        }

        hadSession.current = true;
        // The cookie facade obtains metadata only from the citizen gateway,
        // which already validates email confirmation and the citizen role.
        // A second profile proxy request would repeat the same upstream checks.
        if(citizenCookieSessionsEnabled){
          if(isCurrent())setState('authenticated');
          return;
        }
        const { data: profile, error: profileError } = await client
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .maybeSingle();

        if (profileError) throw profileError;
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
        if (isCurrent()) setState('unavailable');
      }
    };

    const code=citizenCookieSessionsEnabled?new URLSearchParams(window.location.search).get('code'):null;
    if(code){void exchangeCitizenLink(code,'signup').then(()=>{if(active)void checkRole();}).catch(()=>{if(active){setNotice('Email link expired. Please sign in again.');setState('unauthenticated');}}).finally(()=>{window.history.replaceState(null,'',window.location.pathname);});}
    else void checkRole();

    const { data: listener } = client.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION') return;
      if (deferredCheck !== undefined) clearTimeout(deferredCheck);
      if (!session) {
        sequence++;
        if (active) { if (hadSession.current) setNotice(isRTL ? 'آپ کا سیشن ختم ہو گیا ہے۔ دوبارہ سائن ان کریں۔' : 'Your session has ended. Please sign in again.'); setState('unauthenticated'); }
      } else {
        deferredCheck = setTimeout(() => { if (active) void checkRole(); }, 0);
      }
    });

    return () => {
      active = false;
      if (deferredCheck !== undefined) clearTimeout(deferredCheck);
      listener.subscription.unsubscribe();
    };
  }, [retry, isRTL]);

  if (state === 'checking') {
    return <CitizenWorkspaceSkeleton label={isRTL?'صفحہ کھل رہا ہے…':'Loading page…'}/>;
  }
  if (state === 'unavailable') return <CitizenNotice action={<button type="button" className={retryClass} onClick={() => setRetry(n => n + 1)}>{isRTL ? 'دوبارہ کوشش کریں' : 'Try again'}</button>}>{isRTL ? 'اکاؤنٹ کی تصدیق فی الحال دستیاب نہیں۔ دوبارہ کوشش کریں۔' : 'The account service is temporarily unavailable. Please try again.'}</CitizenNotice>;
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
          from: location.pathname,
          error: notice || undefined,
        }}
      />
    );
  }
  return children;
};

export const CitizenRequiredRoute: React.FC<CitizenRequiredRouteProps>=({children})=>{
 const workspace=useCitizenWorkspaceSession();
 const location=useLocation();
 const {isRTL}=useLanguage();
 if(!workspace)return <LegacyCitizenRequiredRoute>{children}</LegacyCitizenRequiredRoute>;
 if(workspace.status==='checking')return <CitizenWorkspaceSkeleton label={isRTL?'صفحہ کھل رہا ہے…':'Loading page…'}/>;
 if(workspace.status==='unavailable')return <CitizenNotice action={<div className="flex flex-wrap gap-3"><button type="button" className={retryClass} onClick={workspace.retry}>{isRTL?'دوبارہ کوشش کریں':'Try again'}</button><Link to="/login" state={{from:location.pathname}} className={retryClass}>{isRTL?'سائن ان':'Sign in'}</Link></div>}>{isRTL?'اکاؤنٹ کی معلومات دستیاب نہیں۔':'Account information is temporarily unavailable.'}</CitizenNotice>;
 if(workspace.status!=='authenticated'||!workspace.citizen)return <Navigate to="/login" replace state={{from:location.pathname,error:workspace.message}}/>;
 return <React.Fragment key={workspace.citizen.id}>{children}</React.Fragment>;
};
