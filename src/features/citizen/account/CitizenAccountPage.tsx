import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { User, LogOut } from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';
import { supabase } from '../../../lib/supabase';
import { openCookiePreferences } from '../../../components/layout/CitizenCookieNotice';

type Account = { id: string; name: string; email: string; phone: string };
type State = 'checking' | 'guest' | 'citizen' | 'unavailable' | 'restricted';
type Action = 'reset' | 'local';

function AccountSkeleton({ label }: { label: string }) {
  const block = 'rounded-md bg-[#E9E5E0]';
  const pill = 'h-11 max-w-full rounded-full bg-[#E9E5E0]';
  return (
    <div aria-busy="true" aria-label={label} data-testid="account-skeleton" className="mt-6 overflow-hidden rounded-[22px] border border-[#DEDAD5] bg-white sm:mt-7">
      <p role="status" className="sr-only">{label}</p>
      <div aria-hidden="true" className="motion-safe:animate-pulse">
        <div className="px-5 py-6 sm:px-8 sm:py-7">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 flex-1 items-center gap-4">
              <div className="h-14 w-14 shrink-0 rounded-full bg-[#E9E5E0]" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className={block + ' h-5 w-36 max-w-full'} />
                <div className={block + ' h-4 w-28 max-w-full'} />
              </div>
            </div>
            <div className={pill + ' w-28 shrink-0'} />
          </div>
          <div className="mt-5 divide-y divide-[#E9E5E0] border-t border-[#E9E5E0]">
            {[0, 1, 2].map(i => <div key={i} className="grid min-w-0 gap-2 py-3.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)] sm:items-center">
              <div className={block + ' h-4 w-24 max-w-full'} />
              <div className={block + ' h-4 max-w-full ' + (i === 1 ? 'w-56' : 'w-36')} />
            </div>)}
          </div>
        </div>
        <div className="border-t border-[#DEDAD5] bg-[#FCFBF9] px-5 py-5 sm:px-8 sm:py-6">
          <div className={block + ' h-6 w-24'} />
          <div className="mt-1 divide-y divide-[#E9E5E0]">
            {[0, 1, 2].map(i => <div key={i} className="grid min-w-0 gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-5">
              <div className="min-w-0 space-y-2">
                <div className={block + ' h-4 w-28 max-w-full'} />
                <div className={block + ' h-4 w-64 max-w-full'} />
              </div>
              <div className={pill + ' justify-self-start sm:justify-self-end ' + (i === 0 ? 'w-52' : 'w-36')} />
            </div>)}
          </div>
          <div className="border-t border-[#E9E5E0] pt-4">
            <div className="flex min-h-11 items-center"><div className={block + ' h-4 w-24'} /></div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CitizenAccountPage() {
  const { isRTL: ur, setLanguage } = useLanguage();
  const l = (en: string, translated: string) => ur ? translated : en;
  const mounted = useRef(false);
  const actionLock = useRef(false);
  const [state, setState] = useState<State>('checking');
  const [account, setAccount] = useState<Account | null>(null);
  const [busy, setBusy] = useState<Action | null>(null);
  const [notice, setNotice] = useState<'reset' | 'error' | null>(null);
  const [resetSent, setResetSent] = useState(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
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
  }, []);

  const act = async (action: Action) => {
    if (!supabase || !account || state !== 'citizen' || actionLock.current) return;
    actionLock.current = true;
    setBusy(action);
    setNotice(null);
    try {
      const { data: verified, error: verificationError } = await supabase.auth.getUser();
      if (verificationError || verified.user?.id !== account.id) throw new Error('Session changed');
      const result = action === 'reset'
        ? await supabase.auth.resetPasswordForEmail(account.email, { redirectTo: window.location.origin + '/reset-password' })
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

  const control = 'inline-flex min-h-11 max-w-full items-center justify-center rounded-full border px-5 py-2.5 text-center text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#681822] disabled:cursor-not-allowed disabled:opacity-50';
  const button = control + ' border-[#D9D5D1] bg-white text-[#681822] hover:bg-[#F1E5E7]';
  const primary = control + ' border-[#681822] bg-[#681822] text-white hover:bg-[#52131b]';
  const detail = 'text-sm leading-relaxed text-[#625D58]';
  const signedIn = state === 'citizen' && !!account;
  const row = 'grid min-w-0 gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-5';

  return (
    <div dir={ur ? 'rtl' : 'ltr'} className="mx-auto w-full max-w-[1000px] px-4 pb-10 pt-4 font-ui text-[#141414] sm:px-8 sm:pt-8">
      <h1 className="font-display text-[clamp(1.9rem,4vw,2.8rem)] font-black leading-tight tracking-tight">{l('Your account', 'آپ کا اکاؤنٹ')}</h1>
      {state === 'checking' ? <AccountSkeleton label={l('Loading account…', 'اکاؤنٹ لوڈ ہو رہا ہے…')} /> : (
      <div className="mt-6 overflow-hidden rounded-[22px] border border-[#DEDAD5] bg-white sm:mt-7">
        <section aria-labelledby="account-profile-heading" className="px-5 py-6 sm:px-8 sm:py-7">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#681822] text-xl font-semibold text-white" aria-hidden="true">
                {signedIn && account?.name.trim() ? Array.from(account.name.trim())[0]?.toLocaleUpperCase() : <User size={24} />}
              </div>
              <div className="min-w-0">
                <h2 id="account-profile-heading" className="text-lg font-semibold leading-tight [overflow-wrap:anywhere]" dir="auto">{signedIn ? account?.name || l('Citizen account', 'شہری اکاؤنٹ') : l('Citizen account', 'شہری اکاؤنٹ')}</h2>
                <p className="mt-1 text-sm text-[#625D58]">{signedIn ? l('Personal information', 'ذاتی معلومات') : l('Sign in or create an account', 'سائن ان کریں یا اکاؤنٹ بنائیں')}</p>
              </div>
            </div>
            {signedIn && <button type="button" disabled={!!busy} onClick={() => void act('local')} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-[#D9D5D1] px-4 text-sm font-semibold text-[#681822] hover:bg-[#F1E5E7] focus-visible:outline-2 disabled:opacity-50"><LogOut size={16} aria-hidden="true" />{l('Sign out', 'سائن آؤٹ')}</button>}
          </div>
          {!signedIn && <div className="mt-5 space-y-4">
            <p className={detail}>{state === 'restricted' ? l('This is not a citizen account.', 'یہ شہری اکاؤنٹ نہیں ہے۔') : state === 'unavailable' ? l('Account verification is unavailable. Sign in when connected.', 'اکاؤنٹ کی تصدیق فی الحال دستیاب نہیں۔') : l('Sign in to access your account information and complaints.', 'اپنی معلومات اور شکایات تک رسائی کے لیے سائن ان کریں۔')}</p>
            <div className="flex flex-wrap gap-3"><Link to="/login" state={{from:'/account'}} className={primary}>{l('Sign in', 'سائن ان')}</Link><Link to="/register" state={{from:'/account'}} className={button}>{l('Create account', 'اکاؤنٹ بنائیں')}</Link></div>
          </div>}
          {signedIn && account && <dl className="mt-5 divide-y divide-[#E9E5E0] border-t border-[#E9E5E0]">
            {[[l('Full name', 'پورا نام'), account.name], [l('Email address', 'ای میل ایڈریس'), account.email], [l('Phone number', 'فون نمبر'), account.phone]].map(([label,value]) => <div key={label} className="grid min-w-0 gap-1 py-3.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)] sm:items-center"><dt className="text-sm text-[#625D58]">{label}</dt><dd dir="auto" className="min-w-0 text-[15px] font-medium [overflow-wrap:anywhere]">{value || l('Not provided', 'درج نہیں')}</dd></div>)}
          </dl>}
          {busy === 'local' && <p role="status" className={detail}>{l('Signing out…', 'سائن آؤٹ جاری ہے…')}</p>}
          {notice === 'error' && !busy && <p role="alert" className="mt-3 text-sm text-[#681822]">{l('The request could not be confirmed. Please try again.', 'درخواست کی تصدیق نہیں ہو سکی۔ دوبارہ کوشش کریں۔')}</p>}
        </section>
        <section aria-labelledby="account-settings-heading" className="border-t border-[#DEDAD5] bg-[#FCFBF9] px-5 py-5 sm:px-8 sm:py-6">
          <h2 id="account-settings-heading" className="text-lg font-semibold tracking-tight">{l('Settings', 'ترتیبات')}</h2>
          <div className="mt-1 divide-y divide-[#E9E5E0]">
            {signedIn && account && <div className={row}>
              <div className="min-w-0"><h3 className="text-[15px] font-semibold">{l('Password', 'پاس ورڈ')}</h3><p className={detail + ' mt-1'}>{l('Reset your password using your registered email.', 'رجسٹرڈ ای میل سے اپنا پاس ورڈ تبدیل کریں۔')}</p>
                {busy === 'reset' && <p role="status" className={detail + ' mt-2'}>{l('Sending request…', 'درخواست بھیجی جا رہی ہے…')}</p>}
                {notice === 'reset' && <p role="status" className="mt-2 text-sm text-[#45413D]">{l('Request accepted. Check your email.', 'درخواست قبول ہو گئی۔ اپنا ای میل دیکھیں۔')}</p>}
              </div>
              <button type="button" className={button + ' justify-self-start sm:justify-self-end'} disabled={!!busy || !account.email || resetSent} onClick={() => void act('reset')}>{l('Send password reset email', 'پاس ورڈ کی بحالی کی ای میل بھیجیں')}</button>
            </div>}
            <div className={row}>
              <div><h3 className="text-[15px] font-semibold">{l('Language', 'زبان')}</h3><p className={detail + ' mt-1'}>{l('Choose your preferred portal language.', 'پورٹل کی پسندیدہ زبان منتخب کریں۔')}</p></div>
              <div className="inline-flex w-fit max-w-full gap-1 rounded-full border border-[#D9D5D1] bg-white p-1 sm:justify-self-end">
                <button type="button" aria-pressed={!ur} onClick={() => setLanguage('en')} className={`min-h-11 rounded-full px-4 text-sm font-medium focus-visible:outline-2 ${!ur ? 'bg-[#681822] text-white' : 'text-[#625D58] hover:bg-[#F1E5E7]'}`}>English</button>
                <button type="button" aria-pressed={ur} onClick={() => setLanguage('ur')} className={`min-h-11 rounded-full px-4 text-sm font-medium focus-visible:outline-2 ${ur ? 'bg-[#681822] text-white' : 'text-[#625D58] hover:bg-[#F1E5E7]'}`}>اردو</button>
              </div>
            </div>
            <div className={row}>
              <div><h3 className="text-[15px] font-semibold">{l('Cookie preferences', 'کوکیز کی ترتیبات')}</h3><p className={detail + ' mt-1'}>{l('Review your saved browser storage preferences.', 'براؤزر اسٹوریج کی محفوظ ترجیحات دیکھیں۔')}</p></div>
              <button type="button" className={button + ' justify-self-start sm:justify-self-end'} onClick={openCookiePreferences}>{l('Manage cookies', 'کوکیز کی ترتیبات')}</button>
            </div>
          </div>
          <div className="border-t border-[#E9E5E0] pt-4">
            <Link to="/privacy-policy" className="inline-flex min-h-11 items-center text-sm font-medium text-[#681822] underline decoration-[#B8A5A6] underline-offset-4 hover:decoration-current focus-visible:outline-2">{l('Privacy policy', 'رازداری کی پالیسی')}</Link>
          </div>
        </section>
      </div>
      )}
    </div>
  );
}
