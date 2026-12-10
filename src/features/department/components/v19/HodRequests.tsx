import {useRef,useState} from 'react';
import type {DepartmentWorkOrder,DepartmentOfficer} from '../../services/fieldOperations';
import {HodOverdueReports} from './HodOverdueReports';
import './complaint-operations.css';
export function HodRequests({departmentId,orders,officers,onDecide,onChanged}:{departmentId:string;orders:DepartmentWorkOrder[];officers:DepartmentOfficer[];onDecide:(id:string,approve:boolean)=>Promise<void>;onChanged:()=>void}){
 const [tab,setTab]=useState<'extensions'|'reports'>('extensions'),[busy,setBusy]=useState<string|null>(null),[feedback,setFeedback]=useState('');
 const lock=useRef(false);
 const rows=orders.filter(o=>!!o.extension_requested_due_at);
 const fmt=(d?:string|null)=>d?new Date(d).toLocaleString('en-PK',{timeZone:'Asia/Karachi',dateStyle:'medium',timeStyle:'short'}):'Not available';
 async function decide(id:string,approve:boolean){if(lock.current)return;lock.current=true;setBusy(id);setFeedback('');try{await onDecide(id,approve);setFeedback(approve?'New deadline approved.':'Request declined. The current deadline remains.');}catch{setFeedback('Decision could not be confirmed. Refresh and try again.');}finally{lock.current=false;setBusy(null);}}
 return <section className="ops-workspace"><header><h2>Requests</h2><p>Review deadline extensions and citizen reports in one place.</p></header>
 <nav className="officer-profile-tabs" aria-label="Request type"><button type="button" aria-pressed={tab==='extensions'} onClick={()=>setTab('extensions')}>Deadline extensions <span>{rows.length}</span></button><button type="button" aria-pressed={tab==='reports'} onClick={()=>setTab('reports')}>Officer reports</button></nav>
 {tab==='extensions'?<div className="ops-flat-section">{feedback&&<p role="status">{feedback}</p>}{!rows.length&&<p>No pending deadline requests.</p>}
 {rows.map(o=><article className="ops-request-row" key={o.id}><div><strong>{o.case_label.replace(/\s+in\s+Not identified$/i,'')}</strong><p>{officers.find(x=>x.user_id===o.officer_id)?.display_name||'Assigned officer'}</p><p>{o.extension_reason||'No reason provided'}</p></div><div><small>Current deadline</small><p>{fmt(o.effective_deadline_at||o.due_at)}</p><small>Requested deadline</small><p>{fmt(o.extension_requested_due_at)}</p></div><div className="ops-request-actions"><button className="complaint-ops-primary" type="button" disabled={!!busy} onClick={()=>void decide(o.id,true)}>Approve</button><button className="complaint-ops-secondary" type="button" disabled={!!busy} onClick={()=>void decide(o.id,false)}>Decline</button></div></article>)}
 </div>:<HodOverdueReports departmentId={departmentId} onDecision={onChanged}/>}</section>
}