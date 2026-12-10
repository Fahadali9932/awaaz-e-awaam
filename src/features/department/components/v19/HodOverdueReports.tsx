import { useEffect,useRef,useState } from 'react';
import { supabase } from '../../../../lib/supabase';
type Report = {id:string;referenceNumber:string;officerName:string;rating:number;note:string;createdAt:string;reviewStatus?:'pending'|'approved'|'dismissed'|'legacy';decisionNote?:string;decisionAt?:string};
export function HodOverdueReports({departmentId,onDecision}:{departmentId:string;onDecision?:()=>void}){
 const [rows,setRows]=useState<Report[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[reload,setReload]=useState(0),[filter,setFilter]=useState<'pending'|'all'>('pending');
 const [selected,setSelected]=useState<Report|null>(null),[note,setNote]=useState(''),[busy,setBusy]=useState(false);
 const lock=useRef(false);
 useEffect(()=>{
  let active=true,running=false;setRows([]);setLoading(true);setError('');
  if(!supabase){setLoading(false);setError('Reports unavailable.');return;}
  const client=supabase;
  async function load(){if(!active||running)return;running=true;try{const {data,error:failure}=await client.rpc('v39_hod_overdue_reports',{p_department:departmentId});if(failure||!Array.isArray(data))throw new Error('Unavailable');if(active){setRows(data);setError('');}}catch{if(active)setError('Reports could not be refreshed.');}finally{running=false;if(active)setLoading(false);}}
  void load();const timer=setInterval(()=>void load(),15000);return()=>{active=false;clearInterval(timer);};
 },[departmentId,reload]);
 async function decide(approve:boolean){
  if(!supabase||!selected||lock.current||note.trim().length<5)return;
  lock.current=true;setBusy(true);setError('');
  try{const {data,error:failure}=await supabase.rpc('v46_review_overdue_report',{p_report:selected.id,p_approve:approve,p_note:note.trim()});if(failure||data?.success!==true)throw new Error('Unavailable');setSelected(null);setNote('');setReload(x=>x+1);onDecision?.();}catch{setError('Decision not confirmed. Refresh and try again.');}finally{lock.current=false;setBusy(false);}
 }
 const visible=rows.filter(r=>filter==='all'||(r.reviewStatus||'legacy')==='pending');
 return <section className="v19-glass-card" style={{padding:20,display:'grid',gap:14}} aria-label="Officer service reports">
  <h2 style={{fontSize:22,margin:0}}>Citizen reports about officers</h2><p style={{margin:0}}>Review complaints that remain unresolved at least 48 hours after the current deadline. Ranking points are deducted only after approval.</p>
  <div style={{display:'flex',gap:8}}><button type="button" aria-pressed={filter==='pending'} onClick={()=>setFilter('pending')}>Awaiting review ({rows.filter(r=>r.reviewStatus==='pending').length})</button><button type="button" aria-pressed={filter==='all'} onClick={()=>setFilter('all')}>All reports</button></div>
  {loading&&<p role="status">Loading reports…</p>}{error&&<p role="alert">{error} <button type="button" onClick={()=>setReload(x=>x+1)}>Retry</button></p>}
  {!loading&&!error&&!visible.length&&<p>No {filter==='pending'?'pending ':' '}officer reports.</p>}
  {visible.map(r=><article key={r.id} style={{border:'1px solid var(--v20-glass-border)',borderRadius:12,padding:14,display:'grid',gap:8}}>
    <strong>{r.referenceNumber} · {r.officerName}</strong><span aria-label={r.rating+' out of 5 stars'}>{'★'.repeat(r.rating)}{'☆'.repeat(5-r.rating)}</span>
    <p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',margin:0}}>{r.note}</p><small>{new Date(r.createdAt).toLocaleString('en-PK',{timeZone:'Asia/Karachi'})} · {r.reviewStatus==='approved'?'Confirmed':r.reviewStatus==='dismissed'?'Dismissed':r.reviewStatus==='pending'?'Awaiting review':'Previously recorded'}</small>
    {r.decisionNote&&<p>{r.decisionNote}</p>}{r.reviewStatus==='pending'&&<button type="button" onClick={()=>{setSelected(r);setNote('');}}>Review report</button>}
  </article>)}
  {selected&&<div role="dialog" aria-label="Review citizen report" className="v19-glass-card" style={{padding:16,display:'grid',gap:10}}><strong>{selected.referenceNumber} · {selected.officerName}</strong><label>Decision reason<textarea value={note} onChange={e=>setNote(e.target.value)} maxLength={500} disabled={busy} style={{display:'block',width:'100%'}}/></label><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button type="button" disabled={busy||note.trim().length<5} onClick={()=>void decide(true)}>Confirm report</button><button type="button" disabled={busy||note.trim().length<5} onClick={()=>void decide(false)}>Dismiss report</button><button type="button" disabled={busy} onClick={()=>setSelected(null)}>Cancel</button></div></div>}
 </section>;
}