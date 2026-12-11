import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';

import { citizenCookieSessionsEnabled, citizenSessionApi, exchangeCitizenLink } from '../../lib/citizenSessionApi';

export const ResetPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [ready,setReady]=useState(!citizenCookieSessionsEnabled);
  useEffect(()=>{
    if(!citizenCookieSessionsEnabled)return;
    let active=true;const code=new URLSearchParams(window.location.search).get('code');
    if(!code){setError('Request a new password reset link.');return;}
    void exchangeCitizenLink(code,'recovery').then(result=>{if(active){if(result.state==='recovery')setReady(true);else setError('Invalid recovery link.');}}).catch(()=>{if(active)setError('Your recovery link is invalid or has expired. Request a new password reset link.');}).finally(()=>{window.history.replaceState(null,'',window.location.pathname);});
    return()=>{active=false;};
  },[]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (password.length < 8) return setError('Use at least 8 characters for your new password.');
    if (password !== confirmPassword) return setError('The passwords do not match.');
    if (!isSupabaseConfigured() || !supabase) return setError('Live password recovery is not configured.');
    setSaving(true);
    if(citizenCookieSessionsEnabled){try{if(!ready)throw new Error('Recovery link required');await citizenSessionApi.updatePassword(password);navigate('/login',{replace:true});}catch(e){setError(e instanceof Error?e.message:'Password could not be updated. Request a new reset link.');}finally{setSaving(false);}return;}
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
          <Input id="new-password" name="citizen-reset-new-password" autoComplete="section-citizen-reset new-password" label="New password" type="password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
          <Input id="confirm-password" name="citizen-reset-confirm-password" autoComplete="section-citizen-reset new-password" label="Confirm new password" type="password" minLength={8} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
          <Button type="submit" variant="primary" className="w-full" isLoading={saving} disabled={!ready}>Save new password</Button>
        </form>
        <Link to="/login" className="mt-5 inline-block text-sm font-semibold text-[#681822] hover:underline">Back to sign in</Link>
      </div>
    </div>
  );
};
