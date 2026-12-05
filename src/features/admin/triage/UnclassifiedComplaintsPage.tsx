import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, Link } from 'react-router-dom';
import { useAdminAuth } from '../../../context/AdminAuthContext';
import { AdminHeader } from '../../auth/components/AdminHeader';
import { assignUnclassified, loadUnclassified, PAGE_SIZE, type TriageItem, type TriageQueue } from './unclassifiedService';
import './unclassified.css';

const reasonLabels: Record<string,string> = {
  NO_DEPARTMENT_MET_THRESHOLD:'No department met the decision threshold',
  UNRESOLVED_AMBIGUITY:'Unresolved ambiguity',
  PRIVACY_REVIEW_REQUIRED:'Privacy or safety review required',
  REQUIRES_ADMIN_REVIEW:'Administrator review required',
  ROUTING_REVIEW_REQUIRED:'Routing requires review',
  CLASSIFIER_UNAVAILABLE:'Classifier unavailable',
};
export function UnclassifiedComplaintsPage() {
  const { isAuthenticated, isCheckingSession } = useAdminAuth();
  const [queue,setQueue] = useState<TriageQueue|null>(null);
  const [page,setPage] = useState(0);
  const [selected,setSelected] = useState<TriageItem|null>(null);
  const [labels,setLabels] = useState<string[]>([]);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const sequence=useRef(0);
  const refresh=useCallback(async(offset:number)=>{
    const request=++sequence.current;
    setLoading(true);setError('');
    try {
      const data=await loadUnclassified(offset);
      if(request!==sequence.current)return;
      if(offset>0 && data.items.length===0){setPage(Math.max(0,Math.ceil(data.total/PAGE_SIZE)-1));return;}
      setQueue(data);
    } catch(e) {
      if(request===sequence.current){setQueue(null);setError(e instanceof Error?e.message:'Queue unavailable.');}
    } finally { if(request===sequence.current)setLoading(false); }
  },[]);
  useEffect(()=>{
    if(isAuthenticated)void refresh(page*PAGE_SIZE);
    return ()=>{sequence.current++;};
  },[isAuthenticated,page,refresh]);
  const close=()=>{setSelected(null);setLabels([]);};
  const assign=async()=>{
    if(!selected||saving||selected.privacyHold||labels.length<1)return;
    setSaving(true);setError('');setNotice('');
    try{
      await assignUnclassified(selected.id,labels);
      setNotice(selected.referenceNumber+' assigned successfully. Human decision recorded.');
      close();await refresh(page*PAGE_SIZE);
    }catch(e){setError(e instanceof Error?e.message:'Assignment not confirmed.');}
    finally{setSaving(false);}
  };
  if(isCheckingSession)return <main role="status">Checking administrator session…</main>;
  if(!isAuthenticated)return <Navigate to="/admin/login?next=unclassified" replace/>;
  const departmentName=(id:string)=>queue?.departments.find(d=>d.id===id)?.name||id;
  return <div className="admin-shell min-h-screen flex flex-col">
    <AdminHeader activeTab="triage"/>
    <main className="triage-main">
      <header className="triage-title">
        <div><p className="triage-eyebrow">Complaint operations</p><h1>Unclassified complaints</h1><p>Review complaints the model could not reliably assign.</p><p><Link to="/admin/ai?view=review_queue">Open flagged model reviews</Link></p></div>
        <button type="button" className="triage-secondary" onClick={()=>void refresh(page*PAGE_SIZE)} disabled={loading||saving}>Refresh</button>
      </header>
      <div className="triage-summary"><div><strong>{queue?.total??'—'}</strong><span>Awaiting routing</span></div><div><strong>{queue?.verifiedCount??'—'}</strong><span>Human-verified decisions</span></div></div>
      {notice&&<p className="triage-message" role="status">{notice}</p>}
      {error&&<p className="triage-error" role="alert">{error}</p>}
      {loading&&<p role="status">Loading live complaints…</p>}
      {!loading&&queue?.items.length===0&&<section className="triage-panel"><h2>No unclassified complaints</h2><p>Complaints requiring initial routing review will appear here.</p></section>}
      {!loading&&queue&&queue.items.length>0&&<section className="triage-panel" aria-label="Pending routing queue">
        {queue.items.map(item=><article key={item.id} className="triage-row">
          <div><span className="triage-reference">{item.referenceNumber}</span><p className="triage-reason">{item.hazard?'Priority · ':''}{reasonLabels[item.reason]||item.reason.replaceAll('_',' ').toLowerCase()||'Routing review required'}</p><p className="triage-preview">{item.text}</p><small>{new Date(item.createdAt).toLocaleString('en-PK',{timeZone:'Asia/Karachi'})}</small></div>
          <div className="triage-row-action"><span>{item.predictedDepartment?departmentName(item.predictedDepartment):'No reliable prediction'}</span><small>{item.confidence===null?'Confidence unavailable':Math.round(item.confidence*100)+'% model score'}</small><button type="button" className="triage-secondary" onClick={()=>{setSelected(item);setLabels([]);setError('');}} disabled={saving}>Review complaint</button></div>
        </article>)}
        <footer className="triage-pagination"><span>{page*PAGE_SIZE+1}–{page*PAGE_SIZE+queue.items.length} of {queue.total}</span><button type="button" className="triage-secondary" onClick={()=>setPage(p=>p-1)} disabled={page===0}>Previous</button><button type="button" className="triage-secondary" onClick={()=>setPage(p=>p+1)} disabled={(page+1)*PAGE_SIZE>=queue.total}>Next</button></footer>
      </section>}
      {selected&&<section className="triage-panel triage-detail" aria-label="Complaint routing review">
        <div className="triage-title"><div><p className="triage-eyebrow">{selected.referenceNumber}</p><h2>Confirm routing</h2></div><button type="button" onClick={close} disabled={saving} className="triage-secondary">Close</button></div>
        <p className="triage-narrative">{selected.text}</p>
        <p>Model candidates: {selected.candidates.length?selected.candidates.map(departmentName).join(', '):'None'}</p>
        {selected.privacyHold?<p role="status" className="triage-error">Privacy or safety review is required. This complaint remains on hold; it cannot be sent to a department until the privacy issue is cleared.</p>:<>
          <fieldset><legend>Choose one or two responsible departments</legend><div className="triage-options">{queue?.departments.map(d=><label key={d.id}><input type="checkbox" checked={labels.includes(d.id)} disabled={saving||(!labels.includes(d.id)&&labels.length===2)} onChange={()=>setLabels(prev=>prev.includes(d.id)?prev.filter(x=>x!==d.id):[...prev,d.id])}/>{d.name}</label>)}</div></fieldset>
          <p className="triage-hint">This decision is recorded for future evaluation. It does not retrain or promote the classifier.</p>
          <button type="button" className="triage-primary" disabled={saving||loading||labels.length===0||!queue} onClick={()=>void assign()}>{saving?'Assigning…':'Confirm and assign'}</button>
        </>}
      </section>}
    </main>
  </div>;
}
