import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { citizenSessionApi, type CitizenDevice, type CitizenSecurityEvent } from '../../lib/citizenSessionApi';

export const CitizenSessionControls:React.FC<{embedded?:boolean}>=({embedded=false})=>{
  const {isRTL}=useLanguage();
  const navigate=useNavigate();
  const [open,setOpen]=useState(false);
  const [devices,setDevices]=useState<CitizenDevice[]>([]);
  const [events,setEvents]=useState<CitizenSecurityEvent[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const load=async()=>{
    setBusy(true);setError('');
    try { const [nextDevices,nextEvents]=await Promise.all([citizenSessionApi.devices(),citizenSessionApi.securityEvents()]);setDevices(nextDevices);setEvents(nextEvents); }
    catch { setError(isRTL?'سیشن کی معلومات دستیاب نہیں۔':'Session information is unavailable.'); }
    finally { setBusy(false); }
  };
  useEffect(()=>{ if(open)void load(); },[open]); // load only when the panel is explicitly opened
  const signOut=async()=>{
    setBusy(true);setError('');
    try { await citizenSessionApi.logout();navigate('/login',{replace:true}); }
    catch { setError(isRTL?'سائن آؤٹ کی تصدیق نہیں ہوئی۔':'Sign-out could not be confirmed. Please retry.'); }
    finally { setBusy(false); }
  };
  const revoke=async(device:CitizenDevice)=>{
    if(device.current){await signOut();return;}
    setBusy(true);setError('');
    try { await citizenSessionApi.revoke(device.device_id);const [nextDevices,nextEvents]=await Promise.all([citizenSessionApi.devices(),citizenSessionApi.securityEvents()]);setDevices(nextDevices);setEvents(nextEvents); }
    catch { setError(isRTL?'سیشن ختم نہیں کیا جا سکا۔':'The session could not be revoked. Please retry.'); }
    finally { setBusy(false); }
  };
  return <section className={embedded?'border-t border-[#E9E5E0]':'rounded-2xl border border-[#E5E1DE] bg-white p-4'} dir={isRTL?'rtl':'ltr'}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <button type="button" aria-label={isRTL?'اکاؤنٹ کی سیکیورٹی':'Account security'} aria-expanded={open} onClick={()=>setOpen(x=>!x)} className="flex min-h-12 flex-1 items-center gap-3 py-3 text-start rounded-lg focus-visible:outline-2 focus-visible:outline-[#681822]">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#F7F3F1] text-[#681822]"><ShieldCheck size={19} aria-hidden="true"/></span>
        <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-[#141414]">{isRTL?'سیکیورٹی اور آلات':'Security & devices'}</span><span className="mt-1 block text-xs leading-relaxed text-[#625D58]">{isRTL?'فعال سیشن اور حالیہ سرگرمی':'Active sessions and recent activity'}</span></span>
        <ChevronDown size={17} className={open?'rotate-180 text-[#681822]':'text-[#625D58]'} aria-hidden="true"/>
      </button>
      {!embedded&&<button type="button" disabled={busy} onClick={()=>void signOut()} className="min-h-11 rounded-xl border border-[#E5E1DE] px-4 text-sm font-semibold text-[#681822] disabled:opacity-50">{isRTL?'سائن آؤٹ':'Sign out'}</button>}
    </div>
    {error&&<p role="alert" className="mt-2 text-sm text-[#681822]">{error}</p>}
    {open&&<div className="mt-3 space-y-3 border-t border-[#E5E1DE] pt-3">
      {busy&&<p role="status" className="text-sm">{isRTL?'براہ کرم انتظار کریں':'Loading sessions…'}</p>}
      {!busy&&!devices.length&&<p className="text-sm text-[#625D58]">{isRTL?'کوئی فعال سیشن نہیں۔':'No active sessions.'}</p>}
      <h3 className="text-sm font-semibold">{isRTL?'فعال سیشنز':'Active sessions'}</h3>
      {devices.map(device=><div key={device.device_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#FAF9F7] p-3">
        <div className="min-w-0 text-sm">
          <p className="font-semibold">{device.current?(isRTL?'موجودہ سیشن':'Current session'):(isRTL?'دوسرا سیشن':'Other session')}</p>
          <p className="text-xs text-[#625D58]">{device.device_label}</p>
          <p className="text-xs text-[#625D58]">{isRTL?'آخری سرگرمی:':'Last active:'} {new Date(device.last_seen_at).toLocaleString(isRTL?'ur-PK':'en-PK')}</p>
          <p className="text-xs text-[#625D58]">{isRTL?'میعاد ختم:':'Expires:'} {new Date(device.absolute_expires_at).toLocaleString(isRTL?'ur-PK':'en-PK')}</p>
        </div>
        {!(embedded&&device.current)&&<button type="button" disabled={busy} onClick={()=>void revoke(device)} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-[#681822] hover:bg-[#F5EBED] disabled:opacity-50">{isRTL?'سیشن ختم کریں':'Revoke session'}</button>}
      </div>)}
      <div className="border-t border-[#E5E1DE] pt-4">
        <h3 className="text-sm font-semibold">{isRTL?'حالیہ سیکیورٹی سرگرمی':'Recent security activity'}</h3>
        <p className="mt-1 text-xs text-[#625D58]">{isRTL?'گزشتہ ۹۰ دن کی زیادہ سے زیادہ ۵۰ سرگرمیاں۔':'Up to 50 events from the last 90 days.'}</p>
        {!busy&&!events.length&&<p className="mt-3 text-sm text-[#625D58]">{isRTL?'کوئی سرگرمی نہیں۔':'No recent activity.'}</p>}
        <div className="mt-3 divide-y divide-[#E5E1DE]">{events.map(event=><div key={event.event_id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><div><p className="font-medium">{event.kind==='sign_in'?(isRTL?'نیا سائن ان':'New sign-in'):event.kind==='password_changed'?(isRTL?'پاس ورڈ تبدیل ہوا':'Password changed'):(isRTL?'سیشن ختم ہوا':'Session ended')}</p><p className="text-xs text-[#625D58]">{event.device_label}</p></div><time className="text-xs text-[#625D58]" dateTime={new Date(event.occurred_at).toISOString()}>{new Date(event.occurred_at).toLocaleString(isRTL?'ur-PK':'en-PK')}</time></div>)}</div>
      </div>
    </div>}
  </section>;
};
