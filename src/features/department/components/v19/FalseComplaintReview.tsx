import { useEffect,useRef,useState } from 'react';
import { supabase } from '../../../../lib/supabase';
const reasons: Record<string,string>={wrong_location:'Wrong location',no_issue_found:'No issue found',duplicate_report:'Duplicate report',other:'Other'};
export function OfficerFalseComplaintFlag({orderId,onSubmitted}:{orderId:string;onSubmitted:()=>void}) {
 const [open,setOpen]=useState(false),[reason,setReason]=useState(''),[note,setNote]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const inFlight=useRef(false);
 const [targets,setTargets]=useState<Array<{id:string;referenceNumber:string;pending:boolean}>>([]),[target,setTarget]=useState(''),[loading,setLoading]=useState(false);
 useEffect(()=>{if(!open||!supabase)return;const client=supabase;let active=true;setLoading(true);setTargets([]);setTarget('');void Promise.resolve(client.rpc('v42_officer_flag_targets',{p_order:orderId})).then(({data,error})=>{if(!active)return;setLoading(false);if(error||!Array.isArray(data)){setMessage('Unable to load linked complaints.');return;}setTargets(data);const eligible=data.filter((row:{pending:boolean})=>!row.pending);if(eligible.length===1)setTarget(eligible[0].id);}).catch(()=>{if(active){setLoading(false);setMessage('Unable to load linked complaints.');}});return()=>{active=false;};},[open,orderId]);
 async function submit(){
  if(!supabase||inFlight.current||!target||!targets.some(row=>row.id===target&&!row.pending)||!reason||note.trim().length<5)return;
  inFlight.current=true;setBusy(true);setMessage('');
  try{const {data,error}=await supabase.rpc('v42_flag_report',{p_order:orderId,p_complaint:target,p_reason:reason,p_note:note.trim()});if(error||data?.success!==true)throw new Error('Unconfirmed');setOpen(false);setMessage('Flag submitted for HOD review. Continue work until a decision is made.');onSubmitted();}
  catch{setMessage('The flag could not be submitted. Refresh the assignment and check the selected complaint.');}
  finally{inFlight.current=false;setBusy(false);}
 }
 return <div className="officer-flag-control">
  {!open&&<button type="button" className="v20-field-btn secondary" onClick={()=>{setOpen(true);setMessage('');}}>⚑ Flag possible false complaint</button>}
  {open&&<section aria-label="Flag possible false complaint" className="v19-glass-card" style={{padding:16,display:'grid',gap:10}}>
   <h3 style={{margin:0}}>Flag possible false complaint</h3><p>Only the department head can approve a flag. Do not stop work until the decision is confirmed.</p>
   <label>Complaint<select value={target} disabled={loading||busy} onChange={e=>setTarget(e.target.value)} style={{display:'block',width:'100%'}}><option value="">{loading?'Loading complaints…':'Select complaint'}</option>{targets.map(row=><option key={row.id} value={row.id} disabled={row.pending}>{row.referenceNumber}{row.pending?' — awaiting review':''}</option>)}</select></label>
   <label>Reason<select value={reason} disabled={busy} onChange={e=>setReason(e.target.value)} style={{display:'block',width:'100%'}}><option value="">Select reason</option>{Object.entries(reasons).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
   <label>Explanation<textarea maxLength={1000} disabled={busy} value={note} onChange={e=>setNote(e.target.value)} style={{display:'block',width:'100%'}} /></label>
   <button type="button" className="v20-field-btn warning" disabled={busy||loading||!target||!reason||note.trim().length<5} onClick={()=>void submit()}>Submit for review</button>
   <button type="button" disabled={busy} onClick={()=>setOpen(false)}>Cancel</button>
  </section>}
  {message&&<p role="status">{message}</p>}
 </div>;
}
type Flag={id:string;referenceNumber:string;officerName:string;reason:string;note:string;status:'pending'|'approved'|'declined';reviewNote?:string};
export function HodFalseComplaintReview({departmentId,onDecision}:{departmentId:string;onDecision:()=>void}){
 const [rows,setRows]=useState<Flag[]>([]),[selected,setSelected]=useState<string|null>(null),[note,setNote]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[reload,setReload]=useState(0);
 const inFlight=useRef(false);
 useEffect(()=>{let active=true;setRows([]);setError('');const client=supabase;if(!client){setError('Review service unavailable.');return;}
  void client.rpc('v40_hod_false_flags',{p_department:departmentId}).then(({data,error:failure})=>{if(!active)return;if(failure||!Array.isArray(data)){setError('Unable to load flags.');return;}setRows(data);});
  return()=>{active=false;};
 },[departmentId,reload]);
 async function decide(approve:boolean){
  if(!supabase||!selected||note.trim().length<5||inFlight.current)return;
  inFlight.current=true;setBusy(true);setError('');
  try{const{data,error:failure}=await supabase.rpc('v40_decide_false_flag',{p_flag:selected,p_department:departmentId,p_approve:approve,p_note:note.trim()});
   if(failure||data?.success!==true)throw new Error('Unconfirmed');setSelected(null);setNote('');setReload(n=>n+1);onDecision();
  }catch{setError('Decision not confirmed. The work order may have changed; refresh before retrying.');}
  finally{setBusy(false);inFlight.current=false;}
 }
 return <section className="v19-glass-card" aria-label="False complaint flags" style={{padding:20,display:'grid',gap:12}}>
  <h2 style={{margin:0,fontWeight:900,fontSize:22}}>FALSE COMPLAINT FLAGS</h2>
  {error&&<p role="alert">{error} <button type="button" onClick={()=>setReload(n=>n+1)}>Refresh</button></p>}
  {!rows.length&&!error&&<p>No recorded flags.</p>}
  {rows.map(row=><article key={row.id} style={{padding:14,border:'1px solid var(--v20-glass-border)',borderRadius:12}}>
   <strong>{row.referenceNumber} · {row.officerName}</strong><p>{reasons[row.reason]||row.reason} · {row.status}</p><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{row.note}</p>
   {row.reviewNote&&<p>Decision: {row.reviewNote}</p>}
   {row.status==='pending'&&<button type="button" disabled={busy} className="v19-nav-tab" onClick={()=>{setSelected(row.id);setNote('');}}>Review flag</button>}
   {selected===row.id&&row.status==='pending'&&<div style={{display:'grid',gap:8,marginTop:10}}><label>Decision reason<textarea value={note} maxLength={500} disabled={busy} onChange={e=>setNote(e.target.value)} style={{display:'block',width:'100%'}} /></label>
    <button type="button" disabled={busy||note.trim().length<5} onClick={()=>void decide(true)}>Approve flag and close this complaint scope</button><button type="button" disabled={busy||note.trim().length<5} onClick={()=>void decide(false)}>Decline flag and continue work</button><button type="button" disabled={busy} onClick={()=>setSelected(null)}>Cancel</button></div>}
  </article>)}
 </section>;
}
