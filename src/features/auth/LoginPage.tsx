import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Input } from '../../components/common/Input';
import { Button } from '../../components/common/Button';
import { CivicEmblem } from '../../components/common/CivicEmblem';
import { useLanguage } from '../../context/LanguageContext';
import { Mail, Lock, LogIn, ArrowRight, Eye, EyeOff, Shield, AlertCircle } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { DEFAULT_COOLDOWN_MS, isRateLimited, rateLimitMessage } from '../citizen/security';
import { classifyCitizenFailure, safeCitizenReturn } from '../citizen/reliability';
import { citizenCookieSessionsEnabled, citizenSessionApi } from '../../lib/citizenSessionApi';
import { useCitizenBotChallenge } from './CitizenBotChallenge';
import { PasswordRecoveryDialog } from './PasswordRecoveryDialog';

export const LoginPage: React.FC = () => {
  const { t, isRTL } = useLanguage();
  const {verify:verifyBot,dialog:botDialog} = useCitizenBotChallenge(isRTL);
  const [remember,setRemember] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = safeCitizenReturn((location.state as { from?: string } | null)?.from);
  const initialError = (location.state as { error?: string } | null)?.error || '';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const signInFlight = useRef(false);
  const signInBlockedUntil = useRef(0);
  const [error, setError] = useState(initialError);
  const [resetEmail, setResetEmail] = useState('');
  const [recoveryError, setRecoveryError] = useState('');
  const recoveryDismissed = useRef(false);
  const recoveryOpen = Boolean(resetEmail || recoveryError);
  const closeRecovery = () => {
    recoveryDismissed.current = true;
    setResetEmail('');
    setRecoveryError('');
  };
  const [retrySeconds, setRetrySeconds] = useState(0);
  const retryDeadline = useRef(0);
  const [resetting, setResetting] = useState(false);
  const resetInFlight = useRef(false);

  useEffect(() => {
    if (retrySeconds === 0) return;
    const interval = window.setInterval(() => {
      setRetrySeconds(Math.max(0, Math.ceil((retryDeadline.current - Date.now()) / 1000)));
    }, 250);
    return () => window.clearInterval(interval);
  }, [retrySeconds]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetInFlight.current || submitted || recoveryOpen || signInFlight.current) return;
    if (Date.now() < signInBlockedUntil.current) { setError(rateLimitMessage(isRTL, Math.ceil((signInBlockedUntil.current - Date.now()) / 1000))); return; }
    signInFlight.current = true;
    setError('');
    closeRecovery();
    setSubmitted(true);
    try {
      if (!isSupabaseConfigured() || !supabase) throw new Error('Live sign-in is not configured.');
      if (citizenCookieSessionsEnabled) {
        if(returnTo==='/dashboard')void import('../citizen/CitizenDashboard').catch(()=>{/* normal route loading remains available */});
        await citizenSessionApi.login(email.trim().toLowerCase(),password,remember,await verifyBot('login'));
        navigate(returnTo,{replace:true}); return;
      }
      const { data, error: authError } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (authError) throw authError;
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', data.user.id)
        .maybeSingle();
      if (profileError) throw profileError;
      if (profile?.role !== 'citizen') {
        await supabase.auth.signOut();
        throw new Error('This is a department account. Please use the department sign-in page.');
      }
      navigate(returnTo, { replace: true });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Unable to sign in.';
      if (isRateLimited(cause)) { signInBlockedUntil.current = Date.now() + DEFAULT_COOLDOWN_MS; setError(rateLimitMessage(isRTL)); return; }
      const failure = classifyCitizenFailure(cause);
      setError(failure === 'offline' ? (isRTL ? 'انٹرنیٹ کنکشن چیک کریں۔' : 'Check your internet connection.') : failure === 'service' ? (isRTL ? 'سائن ان سروس فی الحال دستیاب نہیں۔' : 'Sign-in service is temporarily unavailable. Try again.') : message === 'Invalid login credentials'
        ? 'Email or password is incorrect. Try again, reset your password, or create an account.'
        : message);
    }
    finally { signInFlight.current = false; setSubmitted(false); }
  };

  const handlePasswordReset = async (requestedEmail = email) => {
    if (resetInFlight.current || submitted || Date.now() < retryDeadline.current) return;
    setError('');
    recoveryDismissed.current = false;
    const normalizedEmail = requestedEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setRecoveryError(isRTL ? 'پہلے اپنا درست ای میل ایڈریس درج کریں۔' : 'Enter a valid email address first, then select “Forgot password?”.');
      return;
    }
    if (!isSupabaseConfigured() || !supabase) {
      setRecoveryError(isRTL ? 'پاس ورڈ کی بحالی فی الحال دستیاب نہیں۔' : 'Live password recovery is not configured.');
      return;
    }
    resetInFlight.current = true;
    retryDeadline.current = Date.now() + 15_000;
    setRetrySeconds(15);
    setResetting(true);
    try {
      if (citizenCookieSessionsEnabled) await citizenSessionApi.recover(normalizedEmail,await verifyBot('recover'));
      else {
        const {error:resetError}=await supabase.auth.resetPasswordForEmail(normalizedEmail,{redirectTo:`${window.location.origin}/reset-password`});
        if(resetError) throw resetError;
      }
      if (!recoveryDismissed.current) {
        setRecoveryError('');
        setResetEmail(normalizedEmail);
      }
    } catch (cause) {
      if (recoveryDismissed.current) return;
      setResetEmail(normalizedEmail);
      const failure = cause as { status?: number; code?: string; message?: string };
      const message = failure?.message || '';
      if (failure?.status === 429 || /rate.limit|too many|429/i.test(message) || /rate_limit/.test(failure?.code || '')) {
        setRecoveryError(isRTL
          ? 'ای میل کی درخواستوں کی حد پوری ہو گئی ہے۔ کچھ دیر بعد دوبارہ کوشش کریں۔'
          : 'Too many email requests. Please wait before requesting another password-reset email.');
      } else {
        setRecoveryError(isRTL
          ? 'پاس ورڈ کی بحالی کی ای میل ابھی نہیں بھیجی جا سکی۔ کچھ دیر بعد دوبارہ کوشش کریں۔'
          : 'We could not confirm that your password-reset email was sent. Please try again later.');
      }
    } finally {
      resetInFlight.current = false;
      setResetting(false);
    }
  };

  return (
    <div className="py-4 sm:py-6">
      {botDialog}
      {recoveryOpen && <PasswordRecoveryDialog email={resetEmail} error={recoveryError} isRTL={isRTL} resetting={resetting} retrySeconds={retrySeconds} onClose={closeRecovery} onResend={() => void handlePasswordReset(resetEmail)} />}
      <div className="w-full max-w-[540px] mx-auto px-4">
        <div className="text-center space-y-2 mb-5">
          <div className="inline-flex justify-center mb-1">
            <CivicEmblem size="md" />
          </div>
          <h1 className="font-display font-black text-2xl sm:text-[1.8rem] text-[#141414] uppercase tracking-tight">
            {t('authSignInTitle')}
          </h1>
          <p className="text-sm sm:text-[15px] text-[#5A554E] max-w-sm mx-auto font-ui leading-relaxed">
            {t('authSignInSubtitle')}
          </p>
        </div>

        <div className="bg-white border border-[#D9D3CC] rounded-[20px] p-5 sm:p-7 text-start space-y-5 shadow-[0_8px_28px_rgba(20,20,20,0.04)]">
          <form id="citizen-sign-in-form" onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50/90 p-4 text-sm text-red-900 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <span className="font-bold text-red-950 block">Authentication Notice</span>
                  <p className="leading-relaxed">{error}</p>
                </div>
              </div>
            )}
            <Input
              label={t('authEmail')}
              type="email"
              required
              id="citizen-login-email" name="citizen-login-email" autoComplete="section-citizen-login username" autoCapitalize="none" spellCheck={false} inputMode="email"
              placeholder={t('authEmailPlaceholder')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              leftIcon={<Mail className="w-4 h-4 text-[#625D58]" />}
            />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="citizen-login-password"
                  className="block text-xs sm:text-[13px] font-bold text-[#141414] uppercase tracking-wider"
                >
                  {t('authPassword')} <span className="text-[#681822]">*</span>
                </label>
                <button type="button" onClick={() => void handlePasswordReset()} disabled={recoveryOpen || resetting || submitted || retrySeconds > 0} className="text-xs sm:text-sm font-semibold text-[#625D58] hover:text-[#681822] hover:underline cursor-pointer disabled:cursor-wait disabled:opacity-60">
                  {recoveryOpen ? t('authForgotPassword') : resetting ? (isRTL ? 'درخواست بھیجی جا رہی ہے…' : 'Sending…') : retrySeconds > 0 ? (isRTL ? `دوبارہ بھیجیں (${retrySeconds})` : `Resend in ${retrySeconds}s`) : t('authForgotPassword')}
                </button>
              </div>
              <Input
                type={showPassword ? 'text' : 'password'}
                required
                id="citizen-login-password" name="citizen-login-password" autoComplete="section-citizen-login current-password"
                placeholder={t('authPasswordPlaceholder')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                leftIcon={<Lock className="w-4 h-4 text-[#625D58]" />}
                rightAction={
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? t('passwordHide') : t('passwordShow')}
                    className="p-1.5 text-[#625D58] hover:text-[#141414] focus:outline-none min-w-[36px] min-h-[36px] flex items-center justify-center rounded transition-colors cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                }
              />
            </div>

            <div className="flex items-center justify-between text-xs sm:text-sm text-[#5A554E]">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={remember} onChange={event=>setRemember(event.target.checked)}
                  className="rounded border-[#D9D3CC] bg-white text-[#681822] focus:ring-[#681822] h-4 w-4"
                />
                <span className="font-medium">{t('authRememberMe')}</span>
              </label>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full min-h-[50px] sm:min-h-[54px] rounded-xl text-base font-bold"
              isLoading={submitted}
              disabled={resetting}
              leftIcon={<LogIn className="w-4 h-4 text-[#FFFFFF]" />}
            >
              {isRTL?'سائن ان':'Sign in securely'}
            </Button>
            <div className="text-center pt-3 border-t border-[#EAE7E2]">
              <Link
                to="/register"
                className="text-xs sm:text-sm font-bold text-[#141414] hover:text-[#681822] inline-flex items-center gap-1.5"
              >
                <span>{t('authNoAccount')}</span>
                <ArrowRight className={`w-3.5 h-3.5 ${isRTL ? 'rotate-180' : ''}`} />
              </Link>
            </div>
          </form>
        </div>

        {/* Account security note */}
        <div className="mt-4 p-4 rounded-xl bg-[#FAF9F7] border border-[#D9D3CC] text-start flex items-start gap-3 text-sm text-[#5A554E]">
          <Shield className="w-5 h-5 text-[#681822] shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <span className="font-bold text-[#141414] block">
              Secure citizen access
            </span>
            <p className="text-sm leading-relaxed">
              Sign in to view your complaint history, receive real-time updates, or claim previous complaints.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
