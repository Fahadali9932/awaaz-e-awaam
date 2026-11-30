import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Cookie, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

const KEY = 'awaaz_cookie_preferences_v1';
const EVENT = 'awaaz:manage-cookies';
const MAX_AGE = 180 * 24 * 60 * 60 * 1000;
type Choice = 'accepted' | 'essential';
export function openCookiePreferences() { window.dispatchEvent(new Event(EVENT)); }

function storedChoice(): Choice | null {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (value?.version !== 1 || !['accepted','essential'].includes(value.choice) ||
        typeof value.savedAt !== 'number' || value.savedAt > Date.now() ||
        Date.now() - value.savedAt >= MAX_AGE) return null;
    return value.choice;
  } catch { return null; }
}

export const CitizenCookieNotice: React.FC = () => {
  const { isRTL: ur } = useLanguage();
  const [choice, setChoice] = useState<Choice | null>(storedChoice);
  const [manage, setManage] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const open = () => setManage(true);
    const synchronize = (event: StorageEvent) => {
      if (event.key === KEY || event.key === null) setChoice(storedChoice());
    };
    window.addEventListener(EVENT, open);
    window.addEventListener('storage', synchronize);
    return () => { window.removeEventListener(EVENT, open); window.removeEventListener('storage', synchronize); };
  }, []);

  useEffect(() => {
    if (!manage) return;
    returnFocus.current = document.activeElement as HTMLElement | null;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); setManage(false); return; }
      if (event.key !== 'Tab') return;
      const nodes = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]') ?? []);
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog.current)) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown',onKey);
    return () => {
      document.body.style.overflow = oldOverflow;
      document.removeEventListener('keydown',onKey);
      if (returnFocus.current?.isConnected) returnFocus.current.focus();
    };
  }, [manage]);

  const save = (next: Choice) => {
    try { localStorage.setItem(KEY, JSON.stringify({ version: 1, choice: next, savedAt: Date.now() })); } catch { /* preference lasts for this view when storage is unavailable */ }
    setChoice(next);
    setManage(false);
  };

  const primary = 'min-h-11 rounded-xl bg-[#681822] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#52131b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#681822]';
  const secondary = 'min-h-11 rounded-xl border border-[#D9D5D1] px-5 py-2.5 text-sm font-semibold text-[#141414] transition-colors hover:bg-[#F0EEEA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#681822]';

  if (typeof document === 'undefined' || (choice && !manage)) return null;
  return createPortal(
    <div dir={ur ? 'rtl' : 'ltr'} className="font-ui text-[#141414]">
      {!choice && !manage && (
        <section aria-label={ur ? 'کوکیز کا نوٹس' : 'Cookie notice'} className="citizen-cookie-banner fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-[65] mx-auto max-w-[960px] rounded-2xl border border-[#DDD9D5] bg-[#FAF9F7] p-4 shadow-[0_14px_50px_rgba(20,20,20,0.17)] sm:inset-x-6 sm:p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-center">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <span className="hidden shrink-0 rounded-xl bg-[#F1E5E7] p-3 text-[#681822] sm:block"><Cookie size={22} aria-hidden="true" /></span>
              <div className="min-w-0">
                <h2 className="text-base font-bold leading-tight">{ur ? 'آپ کی رازداری اہم ہے' : 'Your privacy matters'}</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#625D58]">{ur ? 'ہم ویب سائٹ کے ضروری افعال اور اکاؤنٹ کی تصدیق کے لیے براؤزر اسٹوریج استعمال کرتے ہیں۔ اشتہاری یا ٹریکنگ کوکیز استعمال نہیں ہوتیں۔' : 'We use essential browser storage for website functionality and account authentication. We do not use advertising or tracking cookies.'} <Link to="/privacy-policy" className="font-medium text-[#681822] underline underline-offset-2">{ur ? 'رازداری کی پالیسی' : 'Privacy policy'}</Link></p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 md:shrink-0">
              <button type="button" className={secondary} onClick={() => setManage(true)}>{ur ? 'کوکیز کی ترتیبات' : 'Manage cookies'}</button>
              <button type="button" className={primary} onClick={() => save('accepted')}>{ur ? 'کوکیز قبول کریں' : 'Accept cookies'}</button>
            </div>
          </div>
        </section>
      )}
      {manage && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-3 backdrop-blur-sm sm:p-6">
          <div ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="citizen-cookie-title" className="max-h-[calc(100dvh-24px)] w-full max-w-[480px] overflow-y-auto rounded-2xl border border-[#E5E1DE] bg-[#FAF9F7] p-5 shadow-2xl outline-none sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="rounded-xl bg-[#F1E5E7] p-3 text-[#681822]"><Cookie size={24} aria-hidden="true" /></div>
              <button type="button" aria-label={ur ? 'بند کریں' : 'Close cookie settings'} onClick={() => setManage(false)} className="flex h-11 w-11 items-center justify-center rounded-xl text-[#625D58] hover:bg-[#E5E1DE] focus-visible:outline-2"><X size={20}/></button>
            </div>
            <h2 id="citizen-cookie-title" className="mt-4 text-xl font-bold">{ur ? 'کوکیز کی ترتیبات' : 'Cookie preferences'}</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#625D58]">{ur ? 'اپنی رازداری کی ترجیحات دیکھیں۔ ضروری اسٹوریج کو بند نہیں کیا جا سکتا۔' : 'Review your privacy preferences. Essential storage cannot be disabled.'}</p>
            <div className="mt-5 divide-y divide-[#E5E1DE] rounded-xl border border-[#E5E1DE] bg-white px-3">
              {[
                [ur ? 'ضروری اسٹوریج' : 'Strictly necessary', ur ? 'اکاؤنٹ کی تصدیق، زبان اور بنیادی افعال۔' : 'Account authentication, language and core functionality.', ur ? 'ہمیشہ فعال' : 'Always active'],
                [ur ? 'تجزیاتی کوکیز' : 'Analytics cookies', ur ? 'ہم تجزیاتی کوکیز استعمال نہیں کرتے۔' : 'We do not use analytics cookies.', ur ? 'استعمال نہیں ہوتیں' : 'Not used'],
                [ur ? 'اشتہاری کوکیز' : 'Advertising cookies', ur ? 'ہم اشتہاری یا ٹریکنگ کوکیز استعمال نہیں کرتے۔' : 'We do not use advertising or tracking cookies.', ur ? 'استعمال نہیں ہوتیں' : 'Not used'],
              ].map(([title, description, status]) => <div key={title} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-1"><h3 className="text-sm font-semibold">{title}</h3><span className="text-xs font-medium text-[#625D58]">{status}</span></div>
                <p className="mt-1 text-xs leading-relaxed text-[#625D58]">{description}</p>
              </div>)}
            </div>
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              <button type="button" className={secondary} onClick={() => save('essential')}>{ur ? 'صرف ضروری' : 'Essential only'}</button>
              <button type="button" className={primary} onClick={() => save('accepted')}>{ur ? 'ترجیحات محفوظ کریں' : 'Save preferences'}</button>
            </div>
            <p className="mt-4 text-xs text-[#625D58]">{ur ? 'آپ کسی بھی وقت صفحے کے آخر سے ترتیبات تبدیل کر سکتے ہیں۔' : 'You can review these settings any time from the footer.'}</p>
          </div>
        </div>
      )}
    </div>, document.body
  );
};
