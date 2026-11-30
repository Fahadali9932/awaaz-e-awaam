import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { User, Shield, Monitor, Cookie, Globe, LogOut, Lock, ChevronRight, ArrowLeft } from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';
import { supabase } from '../../../lib/supabase';
import { openCookiePreferences } from '../../../components/layout/CitizenCookieNotice';

type Account = { id: string; name: string; email: string; phone: string };
type State = 'checking' | 'guest' | 'citizen' | 'unavailable' | 'restricted';
type Action = 'reset' | 'others' | 'local';
type Panel = 'profile' | 'security' | 'sessions' | 'privacy' | 'language';

export function CitizenAccountPage() {
  const { isRTL: ur, setLanguage } = useLanguage();
  const l = (en: string, translated: string) => ur ? translated : en;
  const mounted = useRef(false);
  const [panel, setPanel] = useState<Panel>('profile');
  const actionLock = useRef(false);
  const [state, setState] = useState<State>('checking');
  const [account, setAccount] = useState<Account | null>(null);
  const [busy, setBusy] = useState<Action | null>(null);
  const [notice, setNotice] = useState<'reset' | 'others' | 'error' | null>(null);
  const [confirmOthers, setConfirmOthers] = useState(false);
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
      setConfirmOthers(false);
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
        : await supabase.auth.signOut({ scope: action });
      if (result.error) throw result.error;
      if (!mounted.current) return;
      if (action === 'local') { setAccount(null); setState('guest'); setPanel('profile'); }
      else {
        setNotice(action);
        if (action === 'reset') setResetSent(true);
      }
    } catch {
      if (mounted.current) setNotice('error');
    } finally {
      actionLock.current = false;
      if (mounted.current) { setBusy(null); setConfirmOthers(false); }
    }
  };

  const control = 'inline-flex min-h-11 max-w-full items-center justify-center gap-2 rounded-full border px-5 py-2.5 text-center text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#681822] disabled:cursor-not-allowed disabled:opacity-50';
  const button = control + ' border-[#D9D5D1] bg-white text-[#681822] hover:bg-[#F1E5E7]';
  const primary = control + ' border-[#681822] bg-[#681822] text-white hover:bg-[#52131b]';
  const detail = 'text-sm leading-relaxed text-[#625D58]';
  const signedIn = state === 'citizen' && !!account;
  const items: { id: Panel; label: string; icon: typeof User }[] = [
    { id: 'profile', label: l('Personal information', 'ذاتی معلومات'), icon: User },
    ...(signedIn ? [
      { id: 'security' as const, label: l('Security', 'سیکیورٹی'), icon: Shield },
      { id: 'sessions' as const, label: l('Your sessions', 'آپ کے سیشن'), icon: Monitor },
    ] : []),
    { id: 'privacy', label: l('Data and privacy', 'ڈیٹا اور رازداری'), icon: Lock },
    { id: 'language', label: l('Language', 'زبان'), icon: Globe },
  ];
  const active = items.find(item => item.id === panel) ?? items[0];
  const select = (id: Panel) => { setPanel(id); setConfirmOthers(false); setNotice(null); };
  const current = active.id;

  return (
    <div dir={ur ? 'rtl' : 'ltr'} className="mx-auto w-full max-w-[1240px] px-4 pb-12 pt-4 text-[#141414] font-ui sm:px-8 sm:pt-8 lg:px-10 lg:pt-10">
      <Link to="/" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[#625D58] hover:text-[#681822] focus-visible:outline-2">
        <ArrowLeft size={16} className={ur ? 'rotate-180' : ''} aria-hidden="true" />{l('Back to home', 'ہوم پر واپس جائیں')}
      </Link>
      <div className="mb-7 mt-4 flex flex-wrap items-end justify-between gap-5 border-b border-[#D9D5D1] pb-6 sm:mb-9 sm:pb-8">
        <div className="min-w-0"><p className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-[#681822]"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#681822]" aria-hidden="true" />{l('CITIZEN PORTAL', 'شہری پورٹل')}</p>
        <h1 className="font-display text-[clamp(2.25rem,4.5vw,3.5rem)] font-black leading-[1.08] tracking-tight">{l('Your account', 'آپ کا اکاؤنٹ')}</h1>
        <p className="mt-3 max-w-xl text-base leading-relaxed text-[#625D58]">{l('Manage your personal information, security and preferences.', 'اپنی ذاتی معلومات، سیکیورٹی اور ترجیحات سنبھالیں۔')}</p></div>
        {signedIn && <span className="inline-flex items-center gap-2 rounded-full border border-[#D9D5D1] px-3 py-2 text-xs font-medium text-[#45413D]"><Shield size={14} className="text-[#681822]" aria-hidden="true" />{l('Verified citizen session', 'تصدیق شدہ شہری سیشن')}</span>}
      </div>
      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[270px_minmax(0,1fr)] lg:gap-9">
        <aside className="min-w-0 rounded-[20px] border border-[#E4E0DB] bg-[#FCFBF9] p-3 sm:p-4 lg:p-5">
          <div className="flex min-w-0 items-center gap-3 border-b border-[#E4E0DB] px-1 pb-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#681822] text-xl font-semibold text-white ring-4 ring-[#EFE4E5]" aria-hidden="true">
              {signedIn && account?.name.trim() ? Array.from(account.name.trim())[0]?.toLocaleUpperCase() : <User size={22} />}
            </div>
            <div className="min-w-0">
              <p className="break-words text-sm font-semibold" dir="auto">{signedIn ? account?.name || l('Citizen', 'شہری') : l('Citizen account', 'شہری اکاؤنٹ')}</p>
              <p className="mt-1 text-xs text-[#625D58]">{signedIn ? l('Signed in', 'سائن ان ہے') : state === 'checking' ? l('Checking session…', 'سیشن کی جانچ…') : state === 'unavailable' ? l('Verification unavailable', 'تصدیق دستیاب نہیں') : l('Not signed in', 'سائن ان نہیں ہے')}</p>
            </div>
          </div>
          <nav aria-label={l('Account settings', 'اکاؤنٹ کی ترتیبات')} className="mt-3 grid grid-cols-1 gap-1 min-[420px]:grid-cols-2 lg:grid-cols-1">
            {items.map(item => <button key={item.id} type="button" aria-current={current === item.id ? 'page' : undefined}
              onClick={() => select(item.id)} className={`flex min-h-12 min-w-0 items-center gap-3 rounded-lg px-3 py-3 text-start text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#681822] ${current === item.id ? 'bg-[#F1E5E7] text-[#681822] font-semibold' : 'text-[#45413D] hover:bg-[#EAE7E2]'}`}>
              <item.icon size={18} className="shrink-0" aria-hidden="true" /><span className="flex-1 break-words">{item.label}</span><ChevronRight size={16} className={`shrink-0 ${current === item.id ? 'opacity-100' : 'opacity-40'} ${ur ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>)}
          </nav>
          {signedIn && <button type="button" disabled={!!busy} onClick={() => void act('local')} className="mt-4 flex min-h-11 w-full items-center gap-3 border-t border-[#E4E0DB] px-3 pt-3 text-start text-sm font-semibold text-[#681822] hover:underline focus-visible:outline-2 disabled:opacity-50"><LogOut size={17} aria-hidden="true" />{l('Sign out', 'سائن آؤٹ')}</button>}
        </aside>
        <section aria-labelledby="account-panel-heading" className="min-w-0 overflow-hidden rounded-[24px] border border-[#E0DCD6] bg-white px-5 py-6 shadow-[0_12px_40px_rgba(20,20,20,0.035)] sm:px-9 sm:py-9">
          <div className="mb-6 flex items-center gap-3 border-b border-[#E5E1DE] pb-5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F1E5E7] text-[#681822]"><active.icon size={21} aria-hidden="true" /></span>
            <h2 id="account-panel-heading" className="min-w-0 break-words text-xl font-semibold tracking-tight sm:text-2xl">{active.label}</h2>
          </div>
          {current === 'profile' && <>
            {state === 'checking' && <p role="status" className={detail}>{l('Checking your secure session…', 'محفوظ سیشن کی جانچ جاری ہے…')}</p>}
            {state !== 'checking' && !signedIn && <div className="max-w-lg space-y-4 py-2">
              <h3 className="text-lg font-semibold">{l('Access your citizen account', 'اپنے شہری اکاؤنٹ تک رسائی حاصل کریں')}</h3>
              <p className={detail}>{state === 'restricted' ? l('This session is not a citizen account.', 'یہ سیشن شہری اکاؤنٹ نہیں ہے۔') : state === 'unavailable' ? l('Account verification is currently unavailable. Sign in when connected.', 'اکاؤنٹ کی تصدیق فی الحال دستیاب نہیں۔') : l('Sign in to view your personal information and security settings.', 'ذاتی معلومات اور سیکیورٹی کی ترتیبات کے لیے سائن ان کریں۔')}</p>
              <div className="flex flex-wrap gap-3"><Link to="/login" state={{from:'/account'}} className={primary}>{l('Sign in', 'سائن ان')}</Link><Link to="/register" state={{from:'/account'}} className={button}>{l('Create account', 'اکاؤنٹ بنائیں')}</Link></div>
            </div>}
            {signedIn && account && <>
              <p className={detail}>{l('Information associated with your citizen account.', 'آپ کے شہری اکاؤنٹ سے متعلق معلومات۔')}</p>
              <dl className="mt-5 divide-y divide-[#E5E1DE] border-y border-[#E5E1DE]">
                {[[l('Full name', 'پورا نام'), account.name], [l('Email address', 'ای میل ایڈریس'), account.email], [l('Phone number', 'فون نمبر'), account.phone]].map(([label,value]) => <div key={label} className="grid gap-2 py-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] sm:items-center"><dt className="text-sm text-[#625D58]">{label}</dt><dd dir="auto" className="min-w-0 break-words text-base font-medium [overflow-wrap:anywhere]">{value || l('Not provided', 'درج نہیں')}</dd></div>)}
              </dl>
            </>}
          </>}
          {current === 'security' && signedIn && account && <div className="space-y-4">
            <h3 className="text-lg font-semibold">{l('Password', 'پاس ورڈ')}</h3>
            <p className={detail}>{l('Request a secure password reset link at your registered email address.', 'اپنے رجسٹرڈ ای میل پر پاس ورڈ کی تبدیلی کا محفوظ لنک حاصل کریں۔')}</p>
            <button type="button" className={button} disabled={!!busy || !account.email || resetSent} onClick={() => void act('reset')}>{l('Send password reset email', 'پاس ورڈ کی بحالی کی ای میل بھیجیں')}</button>
          </div>}
          {current === 'sessions' && signedIn && <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3 border-b border-[#E5E1DE] pb-5"><Monitor size={28} className="text-[#681822]" aria-hidden="true" /><div><h3 className="font-semibold">{l('This browser', 'یہ براؤزر')}</h3><p className={detail}>{l('Current signed-in session', 'موجودہ سائن ان سیشن')}</p></div></div>
            <h3 className="text-lg font-semibold">{l('Other sessions', 'دیگر سیشن')}</h3>
            <p className={detail}>{l('Sign out other sessions without leaving this one. Existing access tokens may remain valid until they expire.', 'موجودہ سیشن برقرار رکھتے ہوئے دیگر سیشن بند کریں۔ موجودہ ٹوکن اپنی مدت تک فعال رہ سکتے ہیں۔')}</p>
            {confirmOthers ? <div className="flex flex-wrap items-center gap-2"><p className={detail}>{l('Sign out all other sessions?', 'تمام دوسرے سیشن بند کریں؟')}</p><button type="button" className={primary} disabled={!!busy} onClick={() => void act('others')}>{l('Confirm', 'تصدیق کریں')}</button><button type="button" className={button} disabled={!!busy} onClick={() => setConfirmOthers(false)}>{l('Cancel', 'منسوخ')}</button></div> : <button type="button" className={button} disabled={!!busy} onClick={() => setConfirmOthers(true)}>{l('Sign out other sessions', 'دیگر سیشن بند کریں')}</button>}
          </div>}
          {current === 'privacy' && <div className="divide-y divide-[#E5E1DE]">
            <div className="space-y-3 pb-6"><h3 className="text-lg font-semibold">{l('Privacy policy', 'رازداری کی پالیسی')}</h3><p className={detail}>{l('Learn how citizen information is handled.', 'جانیں کہ شہری معلومات کو کیسے سنبھالا جاتا ہے۔')}</p><Link to="/privacy-policy" className={button}>{l('Read privacy policy', 'رازداری کی پالیسی پڑھیں')}</Link></div>
            <div className="space-y-3 pt-6"><h3 className="text-lg font-semibold">{l('Cookie preferences', 'کوکیز کی ترتیبات')}</h3><p className={detail}>{l('Review browser storage and your saved preferences.', 'براؤزر اسٹوریج اور اپنی محفوظ ترجیحات دیکھیں۔')}</p><button type="button" className={button} onClick={openCookiePreferences}><Cookie size={17} aria-hidden="true" />{l('Manage cookies', 'کوکیز کی ترتیبات')}</button></div>
          </div>}
          {current === 'language' && <div className="space-y-4"><h3 className="text-lg font-semibold">{l('Display language', 'ظاہری زبان')}</h3><p className={detail}>{l('Choose the language used throughout the citizen portal.', 'شہری پورٹل کی زبان منتخب کریں۔')}</p><div className="flex flex-wrap gap-3"><button type="button" className={!ur ? primary : button} aria-pressed={!ur} onClick={() => setLanguage('en')}>English</button><button type="button" className={ur ? primary : button} aria-pressed={ur} onClick={() => setLanguage('ur')}>اردو</button></div></div>}
          {busy && <p role="status" className="mt-5 text-sm">{l('Processing request…', 'درخواست پر کارروائی جاری ہے…')}</p>}
          {notice && <p role={notice === 'error' ? 'alert' : 'status'} className="mt-5 rounded-xl border border-[#E5E1DE] bg-[#F7F6F3] p-4 text-sm leading-relaxed">{notice === 'reset' ? l('Password reset request accepted. Check your email.', 'پاس ورڈ کی بحالی کی درخواست قبول ہو گئی۔ اپنا ای میل دیکھیں۔') : notice === 'others' ? l('Other sessions have been revoked. Access tokens may remain valid until expiry.', 'دیگر سیشن منسوخ ہو گئے ہیں۔ ٹوکن اپنی مدت تک فعال رہ سکتے ہیں۔') : l('The request could not be confirmed. Please try again later.', 'درخواست کی تصدیق نہیں ہو سکی۔ بعد میں دوبارہ کوشش کریں۔')}</p>}
        </section>
      </div>
    </div>
  );
}
