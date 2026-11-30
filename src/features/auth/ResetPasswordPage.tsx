import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { PasswordStrength } from './PasswordStrength';
import { useLanguage } from '../../context/LanguageContext';
import { Input } from '../../components/common/Input';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { citizenCookieSessionsEnabled, citizenSessionApi, exchangeCitizenLink } from '../../lib/citizenSessionApi';

export const ResetPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const {isRTL}=useLanguage();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(citizenCookieSessionsEnabled && Boolean(new URLSearchParams(window.location.search).get('code')));
  const [linkFailed, setLinkFailed] = useState(false);
  useEffect(() => {
    if (!citizenCookieSessionsEnabled) return;
    const code = new URLSearchParams(window.location.search).get('code');
    if (!code) return;
    let active = true;
    void exchangeCitizenLink(code,'recovery').then(() => {
      if(active) window.history.replaceState(window.history.state,'',window.location.pathname);
    }).catch(() => {
      if(active) { setLinkFailed(true); setError('Open the reset link in the browser where you requested it, or request a new link.'); window.history.replaceState(window.history.state,'',window.location.pathname); }
    }).finally(() => { if(active)setChecking(false); });
    return () => { active=false; };
  }, []);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (password.length < 8) return setError('Use at least 8 characters for your new password.');
    if (password !== confirmPassword) return setError('The passwords do not match.');
    if (citizenCookieSessionsEnabled) {
      if (checking || linkFailed || saving) return;
      setSaving(true);
      try {
        const result = await citizenSessionApi.updatePassword(password);
        navigate('/login',{replace:true,state:{error:result.revocationConfirmed ? undefined : 'Password changed. Some previous session revocations could not be confirmed.'}});
      } catch (err) { setError(err instanceof Error ? err.message : 'Request a new password reset link.'); }
      finally { setSaving(false); }
      return;
    }
    if (!isSupabaseConfigured() || !supabase) return setError('Live password recovery is not configured.');
    setSaving(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (updateError) return setError('Your recovery link is invalid or has expired. Request a new password reset link.');
    navigate('/dashboard', { replace: true });
  };

  return (
    <div className="py-6 sm:py-8 px-4">
      <div className="w-full max-w-[540px] mx-auto rounded-[20px] bg-white border border-[#E5E3E0] p-5 sm:p-8 shadow-[0_8px_28px_rgba(20,20,20,0.04)]">
        <h1 className="font-display font-black text-2xl text-[#141414] uppercase">Set a new password</h1>
        <p className="mt-2 text-sm sm:text-base text-[#323232]">Choose a new password for your citizen account.</p>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <Input id="new-password" label="New password" type="password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
          <PasswordStrength password={password} isRTL={isRTL} />
          <Input id="confirm-password" label="Confirm new password" type="password" minLength={8} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
          <Button type="submit" variant="primary" className="w-full" isLoading={saving} disabled={checking || linkFailed}>Save new password</Button>
        </form>
        <Link to="/login" className="mt-5 inline-block text-sm font-semibold text-[#681822] hover:underline">Back to sign in</Link>
      </div>
    </div>
  );
};
