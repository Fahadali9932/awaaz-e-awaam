import './complaint-operations.css';
import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ArrowUpRight } from 'lucide-react';
import { supabase } from '../../../../lib/supabase';

type Queue = { total: number; departments: { id: string; name: string }[]; items: { id: string; referenceNumber: string; text: string; createdAt: string; hold?: 'privacy'|'classification'|null; reason?: string }[] };
const PAGE_SIZE = 50;

export function HodRoutingReview({ departmentId,onRouted,onCount,searchQuery='' }: { departmentId:string; onRouted: () => void; onCount?: (n:number)=>void;searchQuery?:string }) {
  const countRef=useRef(onCount);countRef.current=onCount;
  const [queue, setQueue] = useState<Queue | null>(null);
  const [offset, setOffset] = useState(0);
  const [reload, setReload] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [labels, setLabels] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const routing = useRef(false);
  const revision = useRef(0);
  const refreshAfterFailure = useRef(false);
  const [routeError, setRouteError] = useState('');
  const [preparing,setPreparing]=useState(false);
  const [prepareNotice,setPrepareNotice]=useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  useEffect(() => {
    let active = true;
    if (!supabase) { setError('Routing service unavailable.'); return; }
    const client = supabase;
    let running = false;
    const refresh = async () => {
      if (!active || running) return;
      running = true;
      const requestRevision = revision.current;
      try {
        const { data, error: failure } = await client.rpc('v52_hod_routing_queue', { p_department:departmentId,p_offset: offset });
      if (!active) return;
      if (failure || !data || !Array.isArray(data.items) || !Array.isArray(data.departments)) { setError('Unable to load the routing review queue.'); return; }
      setError(''); setQueue(data as Queue);countRef.current?.(Number(data.total)||0);
      if (refreshAfterFailure.current) { refreshAfterFailure.current = false; setRouteError(''); }
      } catch { if (active && requestRevision === revision.current && !routing.current) setError('Unable to load the routing review queue.'); }
      finally { running = false; }
    };
    void refresh();
    const timer = window.setInterval(() => {if(document.visibilityState!=='hidden')void refresh();}, 3000);
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    window.addEventListener('focus', onVisible);window.addEventListener('online',onVisible);document.addEventListener('visibilitychange',onVisible);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', onVisible);window.removeEventListener('online',onVisible);document.removeEventListener('visibilitychange',onVisible); };
  }, [departmentId,offset, reload]);
  async function openReview(item:Queue['items'][number]) {
    if(routing.current || preparing)return;
    refreshAfterFailure.current = false; setRouteError('');
    if(selected===item.id){setSelected(null);setLabels([]);setPrepareNotice('');return;}
    setSelected(item.id);setLabels([]);setPrepareNotice('');
    if(item.hold!=='privacy'||!supabase)return;
    setPreparing(true);
    try{
      const {data,error}=await supabase.functions.invoke('prepare-hod-review',{body:{departmentId,complaintId:item.id}});
      if(error)throw Error('Unavailable');
      if(data?.prepared){setReload(v=>v+1);setPrepareNotice('Description recovered. Updating complaint…');}
      else setPrepareNotice('The complaint requires further privacy review before referral.');
    }catch{setPrepareNotice('Could not recover the description. Close and reopen Review to retry.');}
    finally{setPreparing(false);}
  }
  async function route() {
    const item = queue?.items.find(entry => entry.id === selected);
    if (!supabase || !selected || !item || item.hold || routing.current || labels.length < 1 || labels.length > 2) return;
    routing.current = true; revision.current++;
    setBusy(true); setRouteError(''); setSuccess('');
    try {
      const { data, error: failure } = await supabase.rpc('v43_hod_route_complaint', { p_department:departmentId,p_complaint: selected, p_departments: labels });
      if (failure || data?.success !== true) throw new Error('Routing not confirmed');
      setQueue(current=>current?{...current,total:Math.max(0,current.total-1),items:current.items.filter(item=>item.id!==selected)}:current);
      countRef.current?.(Math.max(0,(queue?.total||0)-1));
      setSelected(null); setLabels([]); setSuccess('Complaint referred successfully.'); setOffset(0); setReload(v => v + 1); onRouted();
    } catch { setRouteError('Referral could not be confirmed. Refresh the queue before retrying.'); }
    finally { routing.current = false; revision.current++; setBusy(false); }
  }

  const visibleItems=queue?.items.filter(item=>!searchQuery.trim()||`${item.referenceNumber} ${item.text} ${item.hold||''} Under review`.toLowerCase().includes(searchQuery.trim().toLowerCase()))||[];
  if(queue?.total===0&&!error&&!success)return null;
  return <section aria-label="Complaints needing review" className="hod-review-list">
    {error && <p role="alert" className="hod-review-message">{error} <button type="button" className="complaint-ops-secondary" onClick={() => setReload(v => v + 1)}>Refresh</button></p>}
    {success && <p role="status" className="hod-review-message"><Check size={16} aria-hidden="true"/>{success}</p>}
    {!queue && !error && <p role="status">Loading routing queue…</p>}
    {visibleItems.map(item => {
      const expanded = selected === item.id;
      const title = item.hold === 'privacy' ? 'Complaint awaiting review' : item.hold === 'classification' ? 'Classification review pending' : 'Department referral required';
      return <article key={item.id} className="v19-glass-card hod-review-card" data-expanded={expanded}>
        <header className="hod-review-heading">
          <div className="hod-review-heading-copy">
            <div className="hod-review-meta"><span className="v20-ref-num">#{item.referenceNumber}</span><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}</time><span className="hod-review-status">Under review</span></div>
            <h4>{title}</h4>
          </div>
          <button type="button" className="complaint-ops-secondary hod-review-toggle" aria-expanded={expanded} aria-controls={expanded ? 'hod-review-'+item.id : undefined} aria-label={'Review complaint '+item.referenceNumber} disabled={busy||preparing} onClick={()=>void openReview(item)}>
            {expanded?'Close review':'Review complaint'}<ChevronDown size={16} aria-hidden="true"/>
          </button>
        </header>
        {expanded&&<div id={'hod-review-'+item.id} className="hod-review-content">
          <section className="hod-review-narrative" aria-label="Complaint description">
            <h5>Complaint description</h5>
            <p>{preparing&&item.hold==='privacy'?'Recovering safe complaint description…':item.text}</p>
          </section>
          {item.hold&&prepareNotice&&<p role="status" className="complaint-ops-muted">{prepareNotice}</p>}
          {item.hold?<p className="complaint-ops-muted">{item.hold==='privacy'?'Referral is blocked until a safe complaint description is available.':'Referral is blocked until the existing classification review is completed.'}</p>:<>
            <fieldset className="hod-review-departments" disabled={busy}>
              <legend>Responsible departments <span>Choose up to two</span></legend>
              <div className="hod-review-options">
                {(queue?.departments || []).map(dept => {
                  const checked=labels.includes(dept.id);
                  return <label key={dept.id} className="hod-review-option" data-selected={checked} data-disabled={!checked&&labels.length>=2}>
                    <input type="checkbox" checked={checked} disabled={!checked&&labels.length>=2} onChange={event => {const next=event.target.checked;setLabels(current => next ? current.includes(dept.id)||current.length>=2?current:[...current,dept.id] : current.filter(id=>id!==dept.id));}}/>
                    <span className="hod-review-check" aria-hidden="true">{checked&&<Check size={14}/>}</span><span>{dept.name}</span>
                  </label>;
                })}
              </div>
            </fieldset>
            {routeError && <div role="alert" className="hod-review-message">{routeError}<button type="button" className="complaint-ops-secondary" onClick={()=>{refreshAfterFailure.current=true;revision.current++;setReload(v=>v+1);}}>Refresh</button></div>}
            <footer className="hod-review-footer"><span role="status" className="hod-review-selection">{labels.length} of 2 selected</span><button type="button" className="complaint-ops-primary hod-review-submit" disabled={busy||labels.length===0||!!routeError} onClick={()=>void route()}>{busy?'Referring…':'Refer complaint'}<ArrowUpRight size={16} aria-hidden="true"/></button></footer>
          </>}
        </div>}
      </article>;
    })}
    {queue && queue.total > PAGE_SIZE && <div className="hod-review-pagination">
      <button type="button" className="complaint-ops-secondary" disabled={busy || preparing || offset === 0} onClick={() => { setSelected(null); setLabels([]); refreshAfterFailure.current=false; setRouteError(''); setOffset(v => Math.max(0, v - PAGE_SIZE)); }}>Previous</button>
      <button type="button" className="complaint-ops-secondary" disabled={busy || offset + PAGE_SIZE >= queue.total} onClick={() => { setSelected(null); setOffset(v => v + PAGE_SIZE); }}>Next</button>
    </div>}
  </section>;
}
