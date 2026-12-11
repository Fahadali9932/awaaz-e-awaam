import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Mail, X } from 'lucide-react';

type Props = {
  email: string;
  mode?: 'recovery' | 'registration';
  duplicateAccount?: boolean;
  error: string;
  isRTL: boolean;
  resetting: boolean;
  retrySeconds: number;
  onClose: () => void;
  onResend: () => void;
};

export const PasswordRecoveryDialog: React.FC<Props> = ({
  email, mode = 'recovery', duplicateAccount = false, error, isRTL, resetting, retrySeconds, onClose, onResend,
}) => {
  const isRegistration = mode === 'registration';
  const panel = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  // Move focus before paint so assistive technology encounters the opened dialog immediately.
  useLayoutEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButton.current?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
      }
      if (event.key !== 'Tab') return;
      const controls = Array.from(panel.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]') ?? []);
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && (document.activeElement === first || !panel.current?.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !panel.current?.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', handleKey);
      if (previous?.isConnected && previous !== document.body && previous !== document.documentElement && !previous.matches(':disabled') && !panel.current?.contains(previous)) {
        previous.focus();
      } else {
        document.getElementById(isRegistration ? 'citizen-register-email' : 'citizen-login-email')?.focus();
      }
    };
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#141414]/55 p-4 backdrop-blur-[3px]">
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="recovery-title"
        aria-describedby="recovery-description"
        dir={isRTL ? 'rtl' : 'ltr'}
        className="relative w-full max-w-[420px] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[24px] border border-[#E5E3E0] bg-white p-5 pt-8 text-center text-[#141414] shadow-2xl sm:p-8"
      >
        <button ref={closeButton} type="button" onClick={onClose} aria-label={isRTL ? 'بند کریں' : 'Close dialog'}
          className="absolute end-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-[#625D58] hover:bg-[#F4F1EE] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#681822]">
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F5EBED] text-[#681822]">
          {error ? <AlertCircle className="h-7 w-7" aria-hidden="true" /> : <Mail className="h-7 w-7" aria-hidden="true" />}
        </div>
        <h2 id="recovery-title" className="font-display text-xl font-black tracking-tight sm:text-2xl">
          {duplicateAccount ? (isRTL ? 'ای میل پہلے سے استعمال ہو رہی ہے' : 'Email already in use') : isRegistration ? (isRTL ? 'اپنی ای میل کی تصدیق کریں' : 'Verify your email') : error ? (isRTL ? 'پاس ورڈ کی بحالی' : 'Password recovery') : (isRTL ? 'اپنی ای میل چیک کریں' : 'Check your email')}
        </h2>
        {error ? (
          <p id="recovery-description" role="alert" className="mt-3 text-sm leading-relaxed text-[#681822]">{error}</p>
        ) : (
          <div id="recovery-description" role="status" className="mt-3 space-y-2 text-sm leading-relaxed text-[#514B46]">
            <p>{isRegistration ? (isRTL ? 'تصدیقی ای میل کی درخواست موصول ہو گئی ہے:' : 'Email verification requested for:') : (isRTL ? 'پاس ورڈ کی بحالی کی درخواست موصول ہو گئی ہے۔' : 'Password reset requested for:')}</p>
            <p dir="ltr" className="break-all font-semibold text-[#141414]">{email}</p>
            <p>{isRegistration ? (isRTL ? 'اگر تصدیق درکار ہو تو ان باکس اور اسپیم فولڈر میں لنک دیکھیں۔ اگر اکاؤنٹ پہلے سے موجود ہے تو سائن ان کریں یا پاس ورڈ دوبارہ بنائیں۔' : 'If verification is needed, check your inbox and spam folder for a link. If you already have an account, sign in or reset your password.') : (isRTL ? 'بحالی کا لنک اپنے ان باکس یا اسپیم فولڈر میں دیکھیں۔' : 'Check your inbox or spam folder for the reset link.')}</p>
          </div>
        )}
        {duplicateAccount && (
          <div className="mt-6 space-y-3">
            <button type="button" onClick={onClose} className="min-h-[48px] w-full rounded-xl bg-[#681822] px-4 text-sm font-bold text-white hover:bg-[#52131b] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#681822]">{isRTL ? 'دوسری ای میل استعمال کریں' : 'Use another email'}</button>
            <a href="/login" className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#E5E1DE] px-4 text-sm font-semibold text-[#681822] hover:bg-[#FAF9F7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#681822]">{isRTL ? 'سائن ان کریں' : 'Sign in'}</a>
          </div>
        )}
        {!error && (
          <a href="https://mail.google.com/mail/" target="_blank" rel="noopener noreferrer"
            className="mt-6 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#681822] px-4 text-sm font-bold text-white hover:bg-[#52131b] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#681822]">
            {isRTL ? 'Gmail کھولیں' : 'Open Gmail'}
          </a>
        )}
        {email && !isRegistration && (
          <button type="button" onClick={onResend} disabled={resetting || retrySeconds > 0}
            className="mt-3 min-h-[44px] w-full rounded-xl border border-[#E5E1DE] px-3 text-sm font-semibold text-[#681822] hover:bg-[#FAF9F7] disabled:cursor-not-allowed disabled:text-[#625D58] disabled:opacity-70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#681822]">
            {resetting ? (isRTL ? 'درخواست بھیجی جا رہی ہے…' : 'Sending…') : retrySeconds > 0 ? (isRTL ? `دوبارہ بھیجیں (${retrySeconds})` : `Resend in ${retrySeconds}s`) : (isRTL ? 'دوبارہ لنک بھیجیں' : 'Resend reset email')}
          </button>
        )}
        {!error && <p className="mt-3 text-xs leading-relaxed text-[#625D58]">{isRegistration ? (isRTL ? 'پہلے سے اکاؤنٹ ہے؟ سائن ان کریں یا پاس ورڈ دوبارہ بنائیں۔' : 'Already registered? Sign in or reset your password.') : (isRTL ? 'ای میل نہ ملے تو پتہ چیک کریں۔' : 'No email? Check the address or register.')}</p>}
      </div>
    </div>,
    document.body,
  );
};
