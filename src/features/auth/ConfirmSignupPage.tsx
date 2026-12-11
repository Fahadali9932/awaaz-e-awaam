import React, { useEffect, useLayoutEffect, useState } from 'react';
import { Link,useNavigate } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { CitizenApiError, citizenCookieSessionsEnabled, confirmCitizenSignup } from '../../lib/citizenSessionApi';

// The email token remains in memory only. A URL fragment is not sent to
// Cloudflare or included in normal HTTP referrers.
export function ConfirmSignupPage(){
  const {isRTL}=useLanguage();
  const navigate=useNavigate();
  const [token]=useState(()=>new URLSearchParams(window.location.hash.slice(1)).get('token_hash')??'');
  const [email,setEmail]=useState('');
  const [state,setState]=useState<'checking'|'email'|'submitting'|'error'>('checking');
  const [error,setError]=useState('');
  const valid=citizenCookieSessionsEnabled&&/^[A-Za-z0-9_-]{32,256}$/.test(token);
  const invalidMessage=isRTL?'تصدیقی لنک درست نہیں یا ختم ہو چکا ہے۔':'This confirmation link is invalid or has expired.';
  useLayoutEffect(()=>{
    if(window.location.hash)window.history.replaceState(window.history.state,'',window.location.pathname);
  },[]);
  useEffect(()=>{
    let active=true;
    if(!valid){setState('error');setError(invalidMessage);return;}
    void import('../citizen/CitizenDashboard').catch(()=>{/* normal route loading remains available */});
    void confirmCitizenSignup(token).then(()=>{
      if(active)navigate('/dashboard',{replace:true});
    }).catch(err=>{
      if(!active)return;
      if(err instanceof CitizenApiError&&err.code==='EMAIL_CONTEXT_REQUIRED'){setState('email');return;}
      setError(invalidMessage);setState('error');
    });
    return()=>{active=false;};
  // Only the initial email link is exchanged automatically; language changes
  // must never replay a one-time token.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[token,valid]);

  const submit=async(event:React.FormEvent)=>{
    event.preventDefault();
    if(state!=='email'||!email.trim())return;
    setState('submitting');setError('');
    void import('../citizen/CitizenDashboard').catch(()=>{/* normal route loading remains available */});
    try{await confirmCitizenSignup(token,email.trim().toLowerCase());navigate('/dashboard',{replace:true});}
    catch{setError(invalidMessage);setState('error');}
  };
  return <main dir={isRTL?'rtl':'ltr'} className="min-h-[55svh] grid place-items-center px-4 py-12">
    <section className="w-full max-w-md rounded-3xl bg-white border border-[#EAE7E2] p-7 sm:p-9 text-[#141414]">
      <h1 className="text-2xl font-bold">{isRTL?'ای میل کی تصدیق':'Confirm your email'}</h1>
      {(state==='checking'||state==='submitting')&&<p className="mt-4 text-sm text-[#625D58]" role="status">{isRTL?'آپ کا ڈیش بورڈ کھل رہا ہے…':'Opening your dashboard…'}</p>}
      {state==='email'&&<form onSubmit={submit} className="mt-4 space-y-4">
        <p className="text-sm leading-relaxed text-[#625D58]">{isRTL?'یہ لنک دوسرے براؤزر میں کھلا ہے۔ اپنا رجسٹرڈ ای میل درج کریں۔ پاس ورڈ کی ضرورت نہیں ہے۔':'This link was opened in a different browser. Enter the email address you registered with to securely continue. No password is needed.'}</p>
        <label className="block text-sm font-semibold">{isRTL?'ای میل':'Email address'}<input dir="ltr" className="mt-2 block w-full rounded-xl border border-[#D9D4CF] px-3 py-3" type="email" name="citizen-confirm-email" autoComplete="section-citizen-confirm email" autoCapitalize="none" spellCheck={false} maxLength={254} required value={email} onChange={e=>setEmail(e.target.value)}/></label>
        <button type="submit" className="w-full rounded-xl bg-[#681822] px-4 py-3 font-bold text-white">{isRTL?'تصدیق اور سائن ان':'Continue'}</button>
      </form>}
      {state==='error'&&<div className="mt-4 space-y-4"><p role="alert" className="text-sm text-[#625D58]">{error}</p><Link to="/login" className="inline-block font-semibold text-[#681822]">{isRTL?'سائن ان پر جائیں':'Go to sign in'}</Link></div>}
    </section>
  </main>;
}
