import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { citizenSessionApi, type CitizenDevice } from '../../lib/citizenSessionApi';

export const CitizenSessionControls:React.FC=()=>{
  const {isRTL}=useLanguage();
  const navigate=useNavigate();
  const [open,setOpen]=useState(false);
  const [devices,setDevices]=useState<CitizenDevice[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const load=async()=>{
    setBusy(true);setError('');
    try { setDevices(await citizenSessionApi.devices()); }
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
    try { await citizenSessionApi.revoke(device.device_id);setDevices(await citizenSessionApi.devices()); }
    catch { setError(isRTL?'سیشن ختم نہیں کیا جا سکا۔':'The session could not be revoked. Please retry.'); }
    finally { setBusy(false); }
  };
  return <section className="rounded-2xl border border-[#E5E1DE] bg-white p-4" dir={isRTL?'rtl':'ltr'}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <button type="button" aria-expanded={open} onClick={()=>setOpen(x=>!x)} className="min-h-11 text-sm font-semibold text-[#681822]">{isRTL?'فعال سیشنز':'Active sessions'}</button>
      <button type="button" disabled={busy} onClick={()=>void signOut()} className="min-h-11 rounded-xl border border-[#E5E1DE] px-4 text-sm font-semibold text-[#681822] disabled:opacity-50">{isRTL?'سائن آؤٹ':'Sign out'}</button>
    </div>
    {error&&<p role="alert" className="mt-2 text-sm text-[#681822]">{error}</p>}
    {open&&<div className="mt-3 space-y-3 border-t border-[#E5E1DE] pt-3">
      {busy&&<p role="status" className="text-sm">{isRTL?'براہ کرم انتظار کریں':'Loading sessions…'}</p>}
      {!busy&&!devices.length&&<p className="text-sm text-[#625D58]">{isRTL?'کوئی فعال سیشن نہیں۔':'No active sessions.'}</p>}
      {devices.map(device=><div key={device.device_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#FAF9F7] p-3">
        <div className="min-w-0 text-sm">
          <p className="font-semibold">{device.current?(isRTL?'موجودہ سیشن':'Current session'):(isRTL?'دوسرا سیشن':'Other session')}</p>
          <p className="text-xs text-[#625D58]">{isRTL?'آخری سرگرمی:':'Last active:'} {new Date(device.last_seen_at).toLocaleString(isRTL?'ur-PK':'en-PK')}</p>
          <p className="text-xs text-[#625D58]">{isRTL?'میعاد ختم:':'Expires:'} {new Date(device.absolute_expires_at).toLocaleString(isRTL?'ur-PK':'en-PK')}</p>
        </div>
        <button type="button" disabled={busy} onClick={()=>void revoke(device)} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-[#681822] hover:bg-[#F5EBED] disabled:opacity-50">{isRTL?'سیشن ختم کریں':'Revoke session'}</button>
      </div>)}
    </div>}
  </section>;
};
