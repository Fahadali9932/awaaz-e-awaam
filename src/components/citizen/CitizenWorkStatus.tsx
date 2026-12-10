import { useEffect, useRef, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { useLanguage } from '../../context/LanguageContext';
import { getPublicWorkLabel } from '../../features/citizen/guestTrackingPresentation';

type DeadlineChange={previous:string;revised:string;at:string};
type Work = { originalDeadline?:string; deadlineHistory?:DeadlineChange[]; reportStatus?:'pending'|'approved'|'dismissed'|'legacy'; decisionNote?:string; orderId: string; department: string; assignedAt: string; deadline: string; status: string; serverNow: string; canReport: boolean; reported: boolean };
export function CitizenWorkStatus({ complaintId }: { complaintId: string }) {
  const { language } = useLanguage();
  const ur = language === 'ur';
  const [rows,setRows] = useState<Work[]>([]);
  const [error,setError] = useState(false);
  const [now,setNow] = useState(Date.now());
  const [selected,setSelected] = useState<string|null>(null);
  const [rating,setRating] = useState(0);
  const [note,setNote] = useState('');
  const [busy,setBusy] = useState(false);
  const [result,setResult] = useState('');
  const submitting = useRef(false);
  const clockOffset = useRef(0);
  const [reload,setReload] = useState(0);
  useEffect(() => {
    if (!isSupabaseConfigured() || !supabase) return;
    const client = supabase;
    let active = true;
    setRows([]); setSelected(null); setResult(''); setError(false);
    async function load() {
      try {
        const { data, error: failure } = await client.rpc('v39_citizen_work_status',{p_complaint:complaintId});
        if (!active) return;
        if (failure || !Array.isArray(data)) throw new Error('Unavailable');
        const server = Date.parse(data[0]?.serverNow || '');
        if (Number.isFinite(server)) clockOffset.current = server-Date.now();
        setRows(data as Work[]); setError(false);
      } catch { if(active) setError(true); }
    }
    void load();
    const poll = setInterval(() => void load(),15000);
    const tick = setInterval(() => setNow(Date.now()+clockOffset.current),1000);
    return () => { active=false; clearInterval(poll); clearInterval(tick); };
  },[complaintId,reload]);
  async function report() {
    if (!supabase || submitting.current || !selected || !rows.some(r=>r.orderId===selected && r.canReport) || rating<1 || rating>5 || note.trim().length<5) return;
    submitting.current=true; setBusy(true); setResult('');
    try {
      const {data,error:failure}=await supabase.rpc('v39_report_overdue_officer',{p_complaint:complaintId,p_order:selected,p_rating:rating,p_note:note.trim()});
      if(failure || data?.success!==true) throw new Error('Unavailable');
      setRows(prev=>prev.map(row=>row.orderId===selected?{...row,reported:true,canReport:false,reportStatus:'pending'}:row));
      setSelected(null); setNote(''); setRating(0); setResult(ur?'رپورٹ درج ہو گئی۔':'Your report has been recorded.');
    } catch {setResult(ur?'رپورٹ کی تصدیق نہیں ہوئی۔ دوبارہ کوشش کریں۔':'Report not confirmed. Refresh and try again.');}
    finally {submitting.current=false; setBusy(false);}
  }
  if(!isSupabaseConfigured() || (!rows.length && !error)) return null;
  const date=(value:string)=>new Date(value).toLocaleString(ur?'ur-PK':'en-PK',{timeZone:'Asia/Karachi',dateStyle:'medium',timeStyle:'short'});
  return <section aria-label={ur?'فیلڈ کارروائی':'Field work status'} className="space-y-3">
    <h3 className="font-black text-[#681822]">{ur?'فیلڈ کارروائی':'Field work status'}</h3>
    {error&&<p role="alert" className="text-sm">{ur?'پیش رفت دستیاب نہیں۔':'Work status could not be refreshed.'} <button type="button" onClick={()=>setReload(n=>n+1)}>{ur?'دوبارہ':'Retry'}</button></p>}
    {rows.map(row=>{
      const delta=Date.parse(row.deadline)-now;
      const hours=Math.floor(Math.abs(delta)/3600000), minutes=Math.floor(Math.abs(delta)%3600000/60000);
      const active=['assigned','in_progress','returned'].includes(row.status);
      const eligibleAt=Date.parse(row.deadline)+48*3600000;
      return <article key={row.orderId} className="rounded-xl border border-[#E5E3E0] p-4 space-y-2">
        <strong>{row.department.toUpperCase()}</strong>
        <p className="text-sm">{getPublicWorkLabel(row.status,ur)}</p>
        <p className="text-sm">{ur?'موجودہ آخری تاریخ':'Current deadline'}: {date(row.deadline)}</p>
        {!!row.deadlineHistory?.length&&<details className="text-sm"><summary className="cursor-pointer font-semibold">{ur?'آخری تاریخ کی تاریخ':'Deadline history'} ({row.deadlineHistory.length})</summary>{row.originalDeadline&&<p>{ur?'اصل آخری تاریخ':'Original deadline'}: {date(row.originalDeadline)}</p>}{row.deadlineHistory.map((h,i)=><p key={i}>{date(h.at)} · {date(h.previous)} → {date(h.revised)}</p>)}</details>}
        {active&&Number.isFinite(delta)&&<p className="font-bold text-sm">{delta<0?(ur?'تاخیر':'Overdue'):(ur?'باقی وقت':'Time remaining')}: {hours}h {minutes}m</p>}
        {active&&!row.reported&&<p className="text-xs">{ur?'آخری تاریخ کے 48 گھنٹے بعد غیر حل شدہ شکایت کی رپورٹ کریں۔':'If the issue remains unresolved 48 hours after the current deadline, you can report the officer to the department head.'}</p>}
        {active&&!row.reported&&!row.canReport&&Number.isFinite(eligibleAt)&&<p className="text-xs text-[#625D58]">{ur?'رپورٹ کرنے کا وقت':'Report available from'}: {date(new Date(eligibleAt).toISOString())}</p>}
        {row.reported&&<p className="text-sm">{ur?(row.reportStatus==='approved'?'رپورٹ منظور ہوئی':row.reportStatus==='dismissed'?'رپورٹ مسترد ہوئی':'رپورٹ درج ہے۔'):(row.reportStatus==='approved'?'Report confirmed by department':row.reportStatus==='dismissed'?'Report dismissed by department':row.reportStatus==='pending'?'Report submitted · awaiting department review':'Officer report recorded.')}{row.decisionNote&&<span className="block">{row.decisionNote}</span>}</p>}
        {row.canReport&&!row.reported&&<button type="button" className="font-bold text-[#681822]" onClick={()=>{setSelected(row.orderId);setRating(0);setNote('');setResult('');}}>{ur?'افسر کی رپورٹ کریں':'Report officer'}</button>}
        {selected===row.orderId&&row.canReport&&<div className="space-y-2">
          <fieldset disabled={busy}><legend className="font-semibold">{ur?'درجہ بندی':'Rating'}</legend><div className="flex flex-wrap gap-2">{[1,2,3,4,5].map(n=><button type="button" key={n} aria-label={n+' stars'} aria-pressed={rating===n} className={'rounded border px-3 py-2 '+(rating===n?'bg-[#681822] text-white':'')} onClick={()=>setRating(n)}>{'★'.repeat(n)}</button>)}</div></fieldset>
          <label className="block text-sm">{ur?'تفصیل (ذاتی معلومات نہ لکھیں)':'Details (do not include personal information)'}<textarea maxLength={1000} value={note} disabled={busy} onChange={e=>setNote(e.target.value)} className="block w-full rounded-lg border p-2"/></label>
          <button type="button" disabled={busy||rating===0||note.trim().length<5} onClick={()=>void report()} className="rounded-lg bg-[#681822] text-white px-4 py-2">{ur?'رپورٹ بھیجیں':'Submit report'}</button>
          <button type="button" disabled={busy} onClick={()=>setSelected(null)} className="ms-3">{ur?'منسوخ':'Cancel'}</button>
        </div>}
      </article>;
    })}
    {result&&<p role="status" className="text-sm">{result}</p>}
  </section>;
}
