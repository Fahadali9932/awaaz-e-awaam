import { useEffect,useRef,useState } from 'react';
import { supabase } from '../../../../lib/supabase';
import {CheckCircle2,ChevronRight,RotateCcw,X} from 'lucide-react';
import './flag-review.css';
const reasons: Record<string,string>={wrong_location:'Wrong location',no_issue_found:'No issue found / already resolved',duplicate_report:'Duplicate report',other:'Other'};
export function OfficerFalseComplaintFlag({orderId,onSubmitted}:{orderId:string;onSubmitted:()=>void}) {
 const [open,setOpen]=useState(false),[reason,setReason]=useState(''),[note,setNote]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const inFlight=useRef(false);
 const [targets,setTargets]=useState<Array<{id:string;referenceNumber:string;pending:boolean}>>([]),[target,setTarget]=useState(''),[loading,setLoading]=useState(false);
 useEffect(()=>{if(!open||!supabase)return;const client=supabase;let active=true;setLoading(true);setTargets([]);setTarget('');void Promise.resolve(client.rpc('v42_officer_flag_targets',{p_order:orderId})).then(({data,error})=>{if(!active)return;setLoading(false);if(error||!Array.isArray(data)){setMessage('Unable to load linked complaints.');return;}setTargets(data);const eligible=data.filter((row:{pending:boolean})=>!row.pending);if(eligible.length===1)setTarget(eligible[0].id);}).catch(()=>{if(active){setLoading(false);setMessage('Unable to load linked complaints.');}});return()=>{active=false;};},[open,orderId]);
 async function submit(){
  if(inFlight.current||loading)return;
  if(!supabase){setMessage('Review service unavailable. Try again.');return;}
  if(!target||!targets.some(row=>row.id===target&&!row.pending)){setMessage('Select an eligible complaint. A complaint awaiting review cannot be submitted again.');return;}
  if(!reason){setMessage('Select a reason before submitting.');return;}
  if(note.trim().length<5){setMessage('Enter an explanation of at least 5 characters.');return;}
  inFlight.current=true;setBusy(true);setMessage('');
  try{const {data,error}=await supabase.rpc('v42_flag_report',{p_order:orderId,p_complaint:target,p_reason:reason,p_note:note.trim()});if(error||data?.success!==true)throw new Error('Unconfirmed');setTargets(previous=>previous.map(row=>row.id===target?{...row,pending:true}:row));setOpen(false);setReason('');setNote('');setMessage(data.alreadyPending?'This complaint is already awaiting HOD review.':'Flag submitted for HOD review. Continue work until a decision is made.');onSubmitted();}
  catch{setMessage('Submission was not confirmed. Check your assignment and connection, then try again.');}
  finally{inFlight.current=false;setBusy(false);}
 }
 return <div className="officer-flag-control">
  {!open&&<button type="button" className="v20-field-btn secondary" onClick={()=>{setOpen(true);setMessage('');setReason('');setNote('');}}>⚑ Flag possible false complaint</button>}
  {open&&<section aria-label="Flag possible false complaint" className="v19-glass-card" style={{padding:16,display:'grid',gap:10}}>
   <h3 style={{margin:0}}>Flag possible false complaint</h3><p>Only the department head can approve a flag. Do not stop work until the decision is confirmed.</p>
   <label>Complaint<select value={target} disabled={loading||busy} onChange={e=>setTarget(e.target.value)} style={{display:'block',width:'100%',padding:'10px 12px',border:'1px solid var(--v20-glass-border)',borderRadius:8,background:'var(--v20-card-subsurface, #1b1c20)',color:'var(--v20-text-primary)'}}><option value="">{loading?'Loading complaints…':'Select complaint'}</option>{targets.map(row=><option key={row.id} value={row.id} disabled={row.pending}>{row.referenceNumber}{row.pending?' — awaiting review':''}</option>)}</select></label>
   <label>Reason (required)<select value={reason} disabled={busy} onChange={e=>setReason(e.target.value)} style={{display:'block',width:'100%',padding:'10px 12px',border:'1px solid var(--v20-glass-border)',borderRadius:8,background:'var(--v20-card-subsurface, #1b1c20)',color:'var(--v20-text-primary)'}}><option value="">Select reason</option>{Object.entries(reasons).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
   <label>Explanation (required)<textarea maxLength={1000} disabled={busy} value={note} onChange={e=>setNote(e.target.value)} style={{display:'block',width:'100%',padding:'10px 12px',border:'1px solid var(--v20-glass-border)',borderRadius:8,background:'var(--v20-card-subsurface, #1b1c20)',color:'var(--v20-text-primary)'}} /></label>
   <button type="button" className="v20-field-btn warning" disabled={busy||loading} onClick={()=>void submit()}>{busy?'Submitting…':'Submit for review'}</button>
   {message&&<p role="alert" style={{margin:0}}>{message}</p>}
   {!loading&&targets.length>0&&targets.every(row=>row.pending)&&<p role="status">All linked complaints are already awaiting review.</p>}
   <button type="button" className="v20-field-btn secondary" disabled={busy} onClick={()=>{setOpen(false);setMessage('');}}>Cancel</button>
  </section>}
  {!open&&message&&<p role="status">{message}</p>}
 </div>;
}
type Flag={id:string;referenceNumber:string;officerName:string;reason:string;note:string;status:'pending'|'approved'|'declined';reviewNote?:string};
export function HodFalseComplaintReview({departmentId,onDecision}:{departmentId:string;onDecision:()=>void}){
 const [rows,setRows]=useState<Flag[]>([]),[selected,setSelected]=useState<string|null>(null),[note,setNote]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[reload,setReload]=useState(0);
 const [notice,setNotice]=useState('');
 const [history,setHistory]=useState(false);
 const [validation,setValidation]=useState('');
 const inFlight=useRef(false);
 const confirmed=useRef(new Map<string,Flag>());
 const inputRef=useRef<HTMLTextAreaElement>(null);
 useEffect(()=>{let active=true,running=false;const client=supabase;if(!client){setError('Review service unavailable.');return;}
  const refresh=async()=>{if(!active||running||document.visibilityState==='hidden')return;running=true;try{
   const {data,error:failure}=await client.rpc('v40_hod_false_flags',{p_department:departmentId});
   if(!active)return;
   if(failure||!Array.isArray(data)){setError('Unable to load flags.');return;}
   const next=(data as Flag[]).map(row=>{
    const local=confirmed.current.get(row.id);
    if(row.status!=='pending'){confirmed.current.delete(row.id);return row;}
    return local||row;
   });
   setRows(next);setError('');
  }catch{if(active)setError('Unable to load flags.');}finally{running=false;}};
  void refresh();const timer=setInterval(()=>void refresh(),3000);const focus=()=>void refresh();window.addEventListener('focus',focus);document.addEventListener('visibilitychange',focus);window.addEventListener('online',focus);
  return()=>{active=false;clearInterval(timer);window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',focus);window.removeEventListener('online',focus);};
 },[departmentId,reload]);
 const pending=rows.filter(row=>row.status==='pending');
 const decided=rows.filter(row=>row.status!=='pending');
 useEffect(()=>{if(selected&&!busy&&!pending.some(row=>row.id===selected)){setSelected(null);setNote('');setValidation('');}},[rows,selected,busy]);
 async function decide(approve:boolean){
  if(inFlight.current||!selected)return;
  if(!supabase){setValidation('Review service unavailable.');return;}
  if(note.trim().length<5){setValidation('Enter a decision reason of at least 5 characters.');inputRef.current?.focus();return;}
  const row=pending.find(item=>item.id===selected);if(!row){setValidation('This flag is no longer pending.');return;}
  inFlight.current=true;setBusy(true);setError('');setValidation('');setNotice('');
  try{const{data,error:failure}=await supabase.rpc('v40_decide_false_flag',{p_flag:selected,p_department:departmentId,p_approve:approve,p_note:note.trim()});
   if(failure||data?.success!==true)throw new Error('Unconfirmed');
   const decidedRow:Flag={...row,status:approve?'approved':'declined',reviewNote:note.trim()};
   confirmed.current.set(row.id,decidedRow);
   setRows(current=>current.map(item=>item.id===row.id?decidedRow:item));
   setSelected(null);setNote('');setNotice(approve?'Flag approved. The complaint scope has been closed.':'Flag declined. The officer must continue the assigned work.');
   setReload(n=>n+1);onDecision();
  }catch{setValidation('Decision was not confirmed. Your reason is saved in this form; try again.');}
  finally{setBusy(false);inFlight.current=false;}
 }
 if(!rows.length&&!error&&!notice)return null;
 return <section className="v19-glass-card flag-review-panel" aria-label="False complaint flags">
  <header className="flag-review-header"><div><h2>Reported complaints <span className="flag-review-count">{pending.length}</span></h2><p>Review reports submitted by field officers.</p></div>{decided.length>0&&<button type="button" className="v20-field-btn secondary" aria-expanded={history} onClick={()=>setHistory(v=>!v)}>{history?'Hide history':'Decision history'} ({decided.length})</button>}</header>
  {notice&&<div className="flag-review-notice" role="status"><CheckCircle2 size={18}/><span>{notice}</span><button className="v20-field-btn secondary" type="button" onClick={()=>setNotice('')} aria-label="Dismiss confirmation"><X size={15}/></button></div>}
  {error&&<div role="alert" className="flag-review-error">{error} <button className="v20-field-btn secondary" type="button" onClick={()=>setReload(n=>n+1)}>Retry</button></div>}
  {!pending.length&&<p className="flag-review-empty">No reported complaints awaiting review.</p>}
  {pending.map(row=><article key={row.id} className="flag-review-card">
   <div className="flag-review-top"><div><span className="flag-review-reference">{row.referenceNumber}</span><h3>{reasons[row.reason]||row.reason}</h3><span className="flag-review-muted">Reported by {row.officerName}</span></div><span className="flag-review-status">Pending review</span></div>
   <div className="flag-review-description"><span className="flag-review-muted">Officer explanation</span><p>{row.note}</p></div>
   {selected!==row.id&&<div className="flag-review-actions"><button type="button" disabled={busy} className="v20-field-btn primary" onClick={()=>{setSelected(row.id);setNote('');setValidation('');}}>Review flag <ChevronRight size={16}/></button></div>}
   {selected===row.id&&<div className="flag-review-decision">
    <label htmlFor="flag-decision-reason">Decision reason</label><textarea id="flag-decision-reason" ref={inputRef} value={note} rows={3} maxLength={500} disabled={busy} placeholder="Explain your decision…" onChange={e=>{setNote(e.target.value);setValidation('');}}/>
    <div className="flag-review-helper"><span>Required for approval or decline.</span><span>{note.length}/500</span></div>
    {validation&&<p className="flag-review-error" role="alert">{validation}</p>}
    <div className="flag-review-actions"><button type="button" className="v20-field-btn secondary" disabled={busy} onClick={()=>{setSelected(null);setNote('');setValidation('');}}>Cancel</button><button type="button" className="v20-field-btn warning" disabled={busy} onClick={()=>void decide(false)}><RotateCcw size={16}/> {busy?'Processing…':'Decline flag'}</button><button type="button" className="v20-field-btn primary" disabled={busy} onClick={()=>void decide(true)}><CheckCircle2 size={16}/> {busy?'Processing…':'Approve flag'}</button></div>
    <p className="flag-review-muted">Approval closes this complaint scope. Declining returns it to the officer.</p>
   </div>}
  </article>)}
  {history&&decided.length>0&&<section aria-label="Decision history" className="flag-review-history">{decided.map(row=><article key={row.id} className="flag-review-card"><div className="flag-review-top"><div><span className="flag-review-reference">{row.referenceNumber}</span><h3>{reasons[row.reason]||row.reason}</h3><span className="flag-review-muted">Reported by {row.officerName}</span></div><span className="flag-review-status">{row.status==='approved'?'Approved':'Declined'}</span></div><div className="flag-review-description"><span className="flag-review-muted">Officer explanation</span><p>{row.note}</p><span className="flag-review-muted">Decision</span><p>{row.reviewNote||'No additional reason recorded.'}</p></div></article>)}</section>}
 </section>;
}
