import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { User, Shield, Monitor, Cookie, Globe, X, LogOut, Lock } from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';
import { supabase } from '../../../lib/supabase';
import { openCookiePreferences } from '../../../components/layout/CitizenCookieNotice';

type Account = { id: string; name: string; email: string; phone: string };
type State = 'checking' | 'guest' | 'citizen' | 'unavailable' | 'restricted';
type Action = 'reset' | 'others' | 'local';
type Props = { onClose: () => void; fallbackFocus?: () => HTMLElement | null };

export function CitizenAccountDialog({ onClose, fallbackFocus }: Props) {
  const { isRTL: ur, setLanguage } = useLanguage();
  const l = (en: string, translated: string) => ur ? translated : en;
  const dialog = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const fallbackRef = useRef(fallbackFocus);
  fallbackRef.current = fallbackFocus;
  const mounted = useRef(false);
  const actionLock = useRef(false);
  const [state, setState] = useState<State>('checking');
  const [account, setAccount] = useState<Account | null>(null);
  const [busy, setBusy] = useState<Action | null>(null);
  const [notice, setNotice] = useState<'reset' | 'others' | 'error' | null>(null);
  const [confirmOthers, setConfirmOthers] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  useEffect(() => {
    mounted.current = true;
    const el = dialog.current;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (el) {
      if (typeof el.showModal === 'function') el.showModal();
      if (!el.open) el.setAttribute('open', '');
    }
    el?.querySelector<HTMLElement>('button')?.focus();
    return () => {
      mounted.current = false;
      if (el?.open && typeof el.close === 'function') el.close();
      el?.removeAttribute('open');
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus();
      else fallbackRef.current?.()?.focus();
    };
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
      if (action === 'local') closeRef.current();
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

  const button = 'min-h-11 rounded-xl border border-[#D9D5D1] px-4 py-2 text-sm font-semibold text-[#681822] hover:bg-[#F1E5E7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#681822] disabled:opacity-50';
  const section = 'rounded-2xl border border-[#E5E1DE] bg-white p-4 sm:p-5 space-y-3 min-w-0 shadow-[0_2px_10px_rgba(20,20,20,0.025)]';
  const heading = 'flex items-center gap-2.5 text-base font-semibold tracking-tight [&>svg]:shrink-0 [&>svg]:text-[#681822]';
  const detail = 'text-sm leading-relaxed text-[#625D58]';
  const title = l('Your Awaaz-e-Awam Account', 'آپ کا آوازِ عوام اکاؤنٹ');

  return createPortal(
    <dialog ref={dialog} dir={ur ? 'rtl' : 'ltr'} aria-modal="true" aria-labelledby="citizen-account-title"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-24px)] w-[calc(100%-24px)] max-w-[780px] overflow-y-auto rounded-2xl border border-[#E5E1DE] bg-[#F7F6F3] p-0 text-[#141414] shadow-2xl backdrop:bg-black/50 font-ui sm:rounded-3xl"
    >
      <div className="p-4 sm:p-7">
        <header className="flex items-center justify-between gap-3">
          <span className="font-semibold text-sm text-[#681822]">Awaaz-e-Awam</span>
          <button type="button" aria-label={l('Close account', 'اکاؤنٹ بند کریں')} onClick={onClose} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#E5E1DE] bg-white hover:bg-[#F1E5E7] focus-visible:outline-2"><X size={20} aria-hidden="true" /></button>
        </header>
        <div className="mb-6 mt-2 flex flex-col items-center gap-2 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#681822] text-white ring-4 ring-[#F1E5E7]">
            {account?.name.trim() ? <span className="text-2xl font-semibold" aria-hidden="true">{Array.from(account.name.trim())[0]?.toLocaleUpperCase()}</span> : <User size={28} aria-hidden="true" />}
          </div>
          <h1 id="citizen-account-title" className="text-xl sm:text-2xl font-bold break-words">{title}</h1>
          {state === 'citizen' && account ? <div className="min-w-0 max-w-full space-y-1">
            <p className="text-base font-semibold break-words" dir="auto">{account.name}</p>
            <p className="text-sm text-[#625D58] break-all" dir="ltr">{account.email}</p>
          </div> : <p className={detail}>{l('Manage your account, security and privacy.', 'اپنا اکاؤنٹ، سیکیورٹی اور رازداری سنبھالیں۔')}</p>}
        </div>
        {state === 'checking' && <p role="status" className={detail}>{l('Checking your secure session…', 'محفوظ سیشن کی جانچ جاری ہے…')}</p>}
        {state !== 'checking' && state !== 'citizen' && <section className={section}>
          <h2 className={heading}><User size={18} aria-hidden="true" />{l('Citizen account', 'شہری اکاؤنٹ')}</h2>
          <p className={detail}>{state === 'restricted'
            ? l('This session is not a citizen account.', 'یہ سیشن شہری اکاؤنٹ نہیں ہے۔')
            : state === 'unavailable'
              ? l('Account verification is currently unavailable. Sign in when connected.', 'اکاؤنٹ کی تصدیق فی الحال دستیاب نہیں۔')
              : l('Sign in to view your personal information and security settings.', 'ذاتی معلومات اور سیکیورٹی کی ترتیبات کے لیے سائن ان کریں۔')}</p>
          <div className="flex flex-wrap gap-2">
            <Link to="/login" onClick={onClose} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#681822] px-5 py-2 text-sm font-semibold text-white hover:bg-[#52131b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#681822]">{l('Sign in', 'سائن ان')}</Link>
            <Link to="/register" onClick={onClose} className={button}>{l('Create account', 'اکاؤنٹ بنائیں')}</Link>
          </div>
        </section>}
        {state === 'citizen' && account && <div className="grid gap-3 sm:grid-cols-2">
          <section className={section}>
            <h2 className={heading}><User size={18} aria-hidden="true" />{l('Personal information', 'ذاتی معلومات')}</h2>
            <dl className="space-y-3 text-sm">
              {[[l('Full name', 'پورا نام'), account.name], [l('Email address', 'ای میل ایڈریس'), account.email], [l('Phone number', 'فون نمبر'), account.phone]].map(([label, value]) =>
                <div key={label} className="border-b border-[#E5E1DE] pb-2 last:border-0"><dt className="text-[#625D58] text-xs">{label}</dt><dd className="font-medium break-all" dir="auto">{value || l('Not provided', 'درج نہیں')}</dd></div>)}
            </dl>
          </section>
          <section className={section}>
            <h2 className={heading}><Shield size={18} aria-hidden="true" />{l('Security', 'سیکیورٹی')}</h2>
            <p className={detail}>{l('Request a secure password reset link at your registered email address.', 'اپنے رجسٹرڈ ای میل پر پاس ورڈ کی تبدیلی کا محفوظ لنک حاصل کریں۔')}</p>
            <button type="button" className={button} disabled={!!busy || !account.email || resetSent} onClick={() => void act('reset')}>{l('Send password reset email', 'پاس ورڈ کی بحالی کی ای میل بھیجیں')}</button>
          </section>
          <section className={section + ' sm:col-span-2'}>
            <h2 className={heading}><Monitor size={18} aria-hidden="true" />{l('Your sessions', 'آپ کے سیشن')}</h2>
            <p className={detail}>{l('You are signed in on this browser. Sign out other sessions without leaving this one. Existing access tokens may remain valid until they expire.', 'آپ اس براؤزر پر سائن ان ہیں۔ موجودہ سیشن برقرار رکھتے ہوئے دیگر سیشن بند کریں۔ موجودہ ٹوکن اپنی مدت تک فعال رہ سکتے ہیں۔')}</p>
            {confirmOthers ? <div className="flex flex-wrap items-center gap-2">
              <p className={detail}>{l('Sign out all other sessions?', 'تمام دوسرے سیشن بند کریں؟')}</p>
              <button type="button" className={button} disabled={!!busy} onClick={() => void act('others')}>{l('Confirm', 'تصدیق کریں')}</button>
              <button type="button" className={button} disabled={!!busy} onClick={() => setConfirmOthers(false)}>{l('Cancel', 'منسوخ')}</button>
            </div> : <button type="button" className={button} disabled={!!busy} onClick={() => setConfirmOthers(true)}>{l('Sign out other sessions', 'دیگر سیشن بند کریں')}</button>}
          </section>
        </div>}
        {busy && <p role="status" className="mt-3 text-sm">{l('Processing request…', 'درخواست پر کارروائی جاری ہے…')}</p>}
        {notice && <p role={notice === 'error' ? 'alert' : 'status'} className="mt-3 rounded-xl border border-[#E5E1DE] bg-white p-3 text-sm">{notice === 'reset'
          ? l('Password reset request accepted. Check your email.', 'پاس ورڈ کی بحالی کی درخواست قبول ہو گئی۔ اپنا ای میل دیکھیں۔')
          : notice === 'others'
            ? l('Other sessions have been revoked. Access tokens may remain valid until expiry.', 'دیگر سیشن منسوخ ہو گئے ہیں۔ ٹوکن اپنی مدت تک فعال رہ سکتے ہیں۔')
            : l('The request could not be confirmed. Please try again later.', 'درخواست کی تصدیق نہیں ہو سکی۔ بعد میں دوبارہ کوشش کریں۔')}</p>}
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <section className={section}>
            <h2 className={heading}><Lock size={18} aria-hidden="true" />{l('Data and privacy', 'ڈیٹا اور رازداری')}</h2>
            <Link to="/privacy-policy" onClick={onClose} className="text-sm font-medium text-[#681822] underline">{l('Read our privacy policy', 'رازداری کی پالیسی پڑھیں')}</Link>
            <button type="button" className={button + ' flex items-center gap-2'} onClick={() => { onClose(); window.setTimeout(openCookiePreferences, 0); }}><Cookie size={16} aria-hidden="true" />{l('Cookie preferences', 'کوکیز کی ترتیبات')}</button>
          </section>
          <section className={section}>
            <h2 className={heading}><Globe size={18} aria-hidden="true" />{l('Language', 'زبان')}</h2>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={button} aria-pressed={!ur} onClick={() => setLanguage('en')}>English</button>
              <button type="button" className={button} aria-pressed={ur} onClick={() => setLanguage('ur')}>اردو</button>
            </div>
          </section>
        </div>
        {state === 'citizen' && <button type="button" disabled={!!busy} onClick={() => void act('local')} className={button + ' mt-4 flex w-full items-center justify-center gap-2'}><LogOut size={18} aria-hidden="true" />{l('Sign out of this browser', 'اس براؤزر سے سائن آؤٹ کریں')}</button>}
      </div>
    </dialog>, document.body
  );
}
