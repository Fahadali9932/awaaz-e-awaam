import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { User, LogOut, Mail, Phone, KeyRound, Globe2, Cookie, ArrowUpRight } from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';
import { supabase } from '../../../lib/supabase';
import { openCookiePreferences } from '../../../components/layout/CitizenCookieNotice';

import { citizenCookieSessionsEnabled, citizenSessionApi } from '../../../lib/citizenSessionApi';
import { useCitizenBotChallenge } from '../../auth/CitizenBotChallenge';
import { CitizenSessionControls } from '../../auth/CitizenSessionControls';
import { useCitizenWorkspaceSession,CitizenWorkspaceSkeleton } from '../../auth/CitizenWorkspaceSession';

type Account = { id: string; name: string; email: string; phone: string };
type State = 'checking' | 'guest' | 'citizen' | 'unavailable' | 'restricted';
type Action = 'reset' | 'local';

export function CitizenAccountPage() {
  const { isRTL: ur, setLanguage } = useLanguage();
  const {verify:verifyBot,dialog:botDialog}=useCitizenBotChallenge(ur);
  const l = (en: string, translated: string) => ur ? translated : en;
  const mounted = useRef(false);
  const actionLock = useRef(false);
  const workspace=useCitizenWorkspaceSession();
  const [legacyState,setState]=useState<State>('checking');
  const [legacyAccount,setAccount]=useState<Account|null>(null);
  const state:State=workspace?(workspace.status==='authenticated'?'citizen':workspace.status==='unauthenticated'?'guest':workspace.status):legacyState;
  const account:Account|null=workspace?(workspace.citizen?{id:workspace.citizen.id,name:workspace.citizen.fullName??'',email:workspace.citizen.email,phone:workspace.citizen.phone??''}:null):legacyAccount;
  const [busy, setBusy] = useState<Action | null>(null);
  const [notice, setNotice] = useState<'reset' | 'error' | null>(null);
  const [resetSent, setResetSent] = useState(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if(citizenCookieSessionsEnabled&&workspace)return;
    const client = supabase;
    if (!client) { setState('unavailable'); return; }
    let active = true;
    let sequence = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const verify = async () => {
      const run = ++sequence;
      const current = () => active && run === sequence;
      try {
        const { data: sessionData, error: sessionError } = await client.auth.getSession();
        if (sessionError) throw sessionError;
        if (!sessionData.session) {
          if (current()) { setAccount(null); setState('guest'); }
          return;
        }
        const { data, error } = await client.auth.getUser();
        if (error || !data.user) throw error ?? new Error('No authenticated user');
        const user = data.user;
        const { data: profile, error: profileError } = await client.from('profiles')
          .select('role, full_name').eq('id', user.id).maybeSingle();
        if (profileError) throw profileError;
        if (!current()) return;
        if (profile?.role !== 'citizen') { setAccount(null); setState('restricted'); return; }
        const phone = user.user_metadata?.phone;
        setAccount({
          id: user.id,
          name: typeof profile.full_name === 'string' ? profile.full_name : '',
          email: user.email ?? '',
          phone: typeof phone === 'string' ? phone : '',
        });
        setState('citizen');
      } catch {
        if (current()) { setAccount(null); setState('unavailable'); }
      }
    };
    void verify();
    const { data: listener } = client.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION') return;
      if (timer !== undefined) clearTimeout(timer);
      sequence++;
      setAccount(null);
      setNotice(null);
      setResetSent(false);
      if (!session) { setState('guest'); return; }
      setState('checking');
      timer = setTimeout(() => { if (active) void verify(); }, 0);
    });
    return () => {
      active = false;
      if (timer !== undefined) clearTimeout(timer);
      listener.subscription.unsubscribe();
    };
  }, [Boolean(workspace)]);

  useEffect(()=>{setNotice(null);setResetSent(false);},[account?.id]);

  const act = async (action: Action) => {
    if (!supabase || !account || state !== 'citizen' || actionLock.current) return;
    actionLock.current = true;
    setBusy(action);
    setNotice(null);
    try {
      const { data: verified, error: verificationError } = await supabase.auth.getUser();
      if (verificationError || verified.user?.id !== account.id) throw new Error('Session changed');
      const result = action === 'reset'
        ? (citizenCookieSessionsEnabled ? (await citizenSessionApi.recover(account.email,await verifyBot('recover')), {error:null}) : await supabase.auth.resetPasswordForEmail(account.email, { redirectTo: window.location.origin + '/reset-password' }))
        : await supabase.auth.signOut({ scope: 'local' });
      if (result.error) throw result.error;
      if (!mounted.current) return;
      if (action === 'local') { setAccount(null); setState('guest'); }
      else {
        setNotice(action);
        if (action === 'reset') setResetSent(true);
      }
    } catch {
      if (mounted.current) setNotice('error');
    } finally {
      actionLock.current = false;
      if (mounted.current) setBusy(null);
    }
  };

  const control='inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-[#DED8D2] bg-white px-4 py-2.5 text-sm font-semibold text-[#681822] hover:bg-[#F6EEEC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#681822] disabled:cursor-not-allowed disabled:opacity-50';
  const detail='text-sm leading-relaxed text-[#625D58]';
  const signedIn=state==='citizen'&&!!account;
  const iconBox='grid size-10 shrink-0 place-items-center rounded-xl bg-[#F7F3F1] text-[#681822]';
  const row='flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between';
  if(state==='checking')return <div dir={ur?'rtl':'ltr'} className="mx-auto w-full max-w-[1080px]"><h1 className="mb-7 font-display text-[clamp(2rem,4vw,2.8rem)] font-black leading-tight tracking-tight">{l('Your account','آپ کا اکاؤنٹ')}</h1><CitizenWorkspaceSkeleton label={l('Loading account…','اکاؤنٹ کھل رہا ہے…')}/></div>;
  return <div dir={ur?'rtl':'ltr'} className="mx-auto w-full max-w-[1080px] font-ui text-[#141414]">
    {botDialog}
    <header className="mb-7 flex flex-wrap items-center justify-between gap-4 sm:mb-9">
      <div><h1 className="font-display text-[clamp(2rem,4vw,2.8rem)] font-black leading-[1.1] tracking-tight">{l('Your account','آپ کا اکاؤنٹ')}</h1></div>
      {signedIn&&<button type="button" disabled={!!busy} onClick={()=>void act('local')} className={control}><LogOut size={16} aria-hidden="true"/>{busy==='local'?l('Signing out…','سائن آؤٹ جاری ہے…'):l('Sign out','سائن آؤٹ')}</button>}
    </header>
    {notice==='error'&&<div role="alert" className="mb-4 rounded-xl border border-[#E7C8CD] bg-[#FFF7F7] p-4 text-sm text-[#681822]">{l('The request could not be confirmed. Please try again.','درخواست کی تصدیق نہیں ہو سکی۔ دوبارہ کوشش کریں۔')}</div>}
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-7">
      <section aria-labelledby="account-profile-heading" className="min-w-0 overflow-hidden rounded-[22px] border border-[#DEDAD5] bg-white">
        <div className="border-b border-[#E9E5E0] bg-[#FAF8F5] px-5 py-6 sm:px-7 sm:py-7">
          <div className="flex min-w-0 items-center gap-4">
            <div className="grid size-16 shrink-0 place-items-center rounded-2xl bg-[#681822] text-2xl font-bold text-white" aria-hidden="true">{signedIn&&account?.name.trim()?Array.from(account.name.trim())[0]?.toLocaleUpperCase():<User size={26}/>}</div>
            <div className="min-w-0"><p className="mb-1 text-xs font-medium text-[#625D58]">{l('Citizen account','شہری اکاؤنٹ')}</p><h2 id="account-profile-heading" className="text-xl font-bold tracking-tight [overflow-wrap:anywhere]" dir="auto">{signedIn?account?.name||l('Your profile','آپ کی پروفائل'):l('Welcome','خوش آمدید')}</h2></div>
          </div>
        </div>
        <div className="px-5 py-6 sm:px-7">
          {signedIn&&account?<dl className="space-y-5">
            <div className="flex min-w-0 items-start gap-3"><div className={iconBox}><Mail size={18} aria-hidden="true"/></div><div className="min-w-0 flex-1"><dt className="text-xs font-medium text-[#625D58]">{l('Email address','ای میل ایڈریس')}</dt><dd dir="auto" className="mt-1 text-sm font-semibold [overflow-wrap:anywhere]">{account.email||l('Not provided','درج نہیں')}</dd></div></div>
            <div className="flex min-w-0 items-start gap-3"><div className={iconBox}><Phone size={18} aria-hidden="true"/></div><div className="min-w-0 flex-1"><dt className="text-xs font-medium text-[#625D58]">{l('Phone number','فون نمبر')}</dt><dd dir="auto" className="mt-1 text-sm font-semibold [overflow-wrap:anywhere]">{account.phone||l('Not provided','درج نہیں')}</dd></div></div>
          </dl>:<div className="space-y-4">
            <p className={detail}>{state==='restricted'?l('This is not a citizen account.','یہ شہری اکاؤنٹ نہیں ہے۔'):state==='unavailable'?l('Account information is temporarily unavailable.','اکاؤنٹ کی معلومات فی الحال دستیاب نہیں۔'):l('Sign in to access your account information and complaints.','اپنی معلومات اور شکایات تک رسائی کے لیے سائن ان کریں۔')}</p>
            <div className="flex flex-wrap gap-2"><Link to="/login" state={{from:'/account'}} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#681822] px-5 text-sm font-semibold text-white hover:bg-[#52131B]">{l('Sign in','سائن ان')}</Link>{state==='unavailable'&&workspace&&<button type="button" className={control} onClick={workspace.retry}>{l('Try again','دوبارہ کوشش کریں')}</button>}<Link to="/register" state={{from:'/account'}} className={control}>{l('Create account','اکاؤنٹ بنائیں')}</Link></div>
          </div>}
        </div>
      </section>
      <section aria-labelledby="account-settings-heading" className="min-w-0 rounded-[22px] border border-[#DEDAD5] bg-white px-5 py-5 sm:px-7 sm:py-6">
        <h2 id="account-settings-heading" className="mb-1 text-lg font-bold tracking-tight">{l('Settings','ترتیبات')}</h2>
        <div className="divide-y divide-[#E9E5E0]">
          {signedIn&&account&&<div className={row}>
            <div className="flex min-w-0 items-start gap-3"><div className={iconBox}><KeyRound size={18} aria-hidden="true"/></div><div className="min-w-0"><h3 className="text-sm font-semibold">{l('Password','پاس ورڈ')}</h3><p className="mt-1 text-xs leading-relaxed text-[#625D58]">{l('Reset using your email.','ای میل سے پاس ورڈ تبدیل کریں۔')}</p>{notice==='reset'&&<p role="status" className="mt-2 text-xs text-[#625D58]">{l('Request accepted. Check your email.','درخواست قبول ہو گئی۔ اپنا ای میل دیکھیں۔')}</p>}</div></div>
            <button type="button" className={control+' self-start sm:self-auto'} disabled={!!busy||!account.email||resetSent} onClick={()=>void act('reset')}>{busy==='reset'?l('Sending…','بھیجا جا رہا ہے…'):l('Send password reset email','پاس ورڈ کی بحالی کی ای میل بھیجیں')}</button>
          </div>}
          <div className={row}><div className="flex items-center gap-3"><div className={iconBox}><Globe2 size={18} aria-hidden="true"/></div><h3 className="text-sm font-semibold">{l('Language','زبان')}</h3></div><div className="inline-flex w-fit rounded-xl bg-[#F4F1EE] p-1"><button type="button" aria-pressed={!ur} onClick={()=>setLanguage('en')} className={`min-h-10 rounded-lg px-4 text-sm font-semibold focus-visible:outline-2 ${!ur?'bg-white text-[#681822] shadow-sm':'text-[#625D58]'}`}>English</button><button type="button" aria-pressed={ur} onClick={()=>setLanguage('ur')} className={`min-h-10 rounded-lg px-4 text-sm font-semibold focus-visible:outline-2 ${ur?'bg-white text-[#681822] shadow-sm':'text-[#625D58]'}`}>اردو</button></div></div>
          <div className={row}><div className="flex items-center gap-3"><div className={iconBox}><Cookie size={18} aria-hidden="true"/></div><h3 className="text-sm font-semibold">{l('Cookie preferences','کوکیز کی ترتیبات')}</h3></div><button type="button" className={control+' self-start sm:self-auto'} onClick={openCookiePreferences}>{l('Manage cookies','کوکیز کی ترتیبات')}</button></div>
        </div>
        {citizenCookieSessionsEnabled&&signedIn&&account&&<CitizenSessionControls key={account.id} embedded/>}
        <div className="border-t border-[#E9E5E0] pt-3"><Link to="/privacy-policy" className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-[#681822] hover:underline focus-visible:outline-2">{l('Privacy policy','رازداری کی پالیسی')}<ArrowUpRight size={14} aria-hidden="true"/></Link></div>
      </section>
    </div>
  </div>;
}
