import { useState, useRef } from 'react';
import { supabase } from '../../lib/supabase';
export function LinkGuestComplaint({ur,onLinked}:{ur:boolean;onLinked:()=>void}){
 const [code,setCode]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[confirm,setConfirm]=useState(false);
 const lock=useRef(false);
 async function submit(){
  if(!supabase||lock.current||!confirm||!/^\d{24}$/.test(code))return;
  lock.current=true;setBusy(true);setMessage('');
  try{
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code))),b=>b.toString(16).padStart(2,'0')).join('');
   const {data,error}=await supabase.rpc('v44_link_tracking_receipt',{p_tracking_hash:hash});
   if(error||data?.success!==true)throw new Error('Unavailable');
   setCode('');setConfirm(false);setMessage(ur?'شکایت منسلک ہو گئی۔':'Complaint linked to your account.');onLinked();
  }catch{setMessage(ur?'شکایت منسلک نہیں ہو سکی۔ نمبر چیک کریں یا بعد میں کوشش کریں۔':'Could not link the complaint. Check your private number or try again later.');}
  finally{setBusy(false);lock.current=false;}
 }
 return <section className="rounded-2xl border border-[#E5E3E0] bg-white p-5 space-y-3">
  <h2 className="font-bold text-lg">{ur?'شکایت اکاؤنٹ سے منسلک کریں':'Link a complaint'}</h2>
  <p className="text-sm text-[#625D58]">{ur?'اپنی رسید کا نجی ٹریکنگ نمبر درج کریں۔':'Enter the private tracking number from your own complaint receipt. Linking is permanent and lets you manage that complaint from this account.'}</p>
  <form className="space-y-3" onSubmit={e=>{e.preventDefault();void submit();}}>
   <label className="block text-sm font-semibold">{ur?'نجی ٹریکنگ نمبر':'24-digit private tracking number'}<input className="block w-full max-w-md rounded-lg border p-3 mt-1 font-mono text-base" type="password" inputMode="numeric" autoComplete="off" value={code} disabled={busy} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,24))}/></label>
   <label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)} disabled={busy}/>{ur?'یہ میری اپنی شکایت ہے۔':'This is my own complaint.'}</label>
   <button type="submit" disabled={busy||code.length!==24||!confirm} className="rounded-lg bg-[#681822] text-white px-4 py-3 font-semibold text-sm disabled:opacity-50">{busy?(ur?'منسلک ہو رہی ہے…':'Linking…'):(ur?'شکایت منسلک کریں':'Link complaint')}</button>
   {message&&<p role="status" className="text-sm">{message}</p>}
  </form>
 </section>
}