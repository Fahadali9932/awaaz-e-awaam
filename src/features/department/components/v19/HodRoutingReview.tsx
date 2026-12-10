import './complaint-operations.css';
import { useEffect, useRef, useState } from 'react';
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
      try {
        const { data, error: failure } = await client.rpc('v52_hod_routing_queue', { p_department:departmentId,p_offset: offset });
      if (!active) return;
      if (failure || !data || !Array.isArray(data.items) || !Array.isArray(data.departments)) { setError('Unable to load the routing review queue.'); return; }
      setError(''); setQueue(data as Queue);countRef.current?.(Number(data.total)||0);
      } catch { if (active) setError('Unable to load the routing review queue.'); }
      finally { running = false; }
    };
    void refresh();
    const timer = window.setInterval(() => {if(document.visibilityState!=='hidden')void refresh();}, 3000);
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    window.addEventListener('focus', onVisible);window.addEventListener('online',onVisible);document.addEventListener('visibilitychange',onVisible);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', onVisible);window.removeEventListener('online',onVisible);document.removeEventListener('visibilitychange',onVisible); };
  }, [departmentId,offset, reload]);
  async function openReview(item:Queue['items'][number]) {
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
    if (!supabase || !selected || busy || labels.length < 1 || labels.length > 2) return;
    setBusy(true); setError(''); setSuccess('');
    try {
      const { data, error: failure } = await supabase.rpc('v43_hod_route_complaint', { p_department:departmentId,p_complaint: selected, p_departments: labels });
      if (failure || data?.success !== true) throw new Error('Routing not confirmed');
      setQueue(current=>current?{...current,total:Math.max(0,current.total-1),items:current.items.filter(item=>item.id!==selected)}:current);
      setSelected(null); setLabels([]); setSuccess('Complaint referred successfully.'); setOffset(0); setReload(v => v + 1); onRouted();
    } catch { setError('Routing was not confirmed. Refresh and check the complaint before retrying.'); }
    finally { setBusy(false); }
  }

  const visibleItems=queue?.items.filter(item=>!searchQuery.trim()||`${item.referenceNumber} ${item.text} ${item.hold||''} Under review`.toLowerCase().includes(searchQuery.trim().toLowerCase()))||[];
  if(queue?.total===0&&!error&&!success)return null;
  return <section aria-label="Complaints needing review" style={{display:'flex',flexDirection:'column',gap:16}}>
    {error && <p role="alert">{error} <button type="button" onClick={() => setReload(v => v + 1)}>Refresh</button></p>}
    {success && <p role="status">{success}</p>}
    {!queue && !error && <p role="status">Loading routing queue…</p>}
    {visibleItems.map(item => <article key={item.id} className="v19-glass-card v20-horizontal-complaint-card" style={{display:'flex',flexDirection:'column',alignItems:'stretch',gap:14,cursor:'default'}}>
      <div className="v20-card-top-row"><div className="v20-card-meta"><span className="v20-ref-num">#{item.referenceNumber}</span><span className="v20-card-date"> · {new Date(item.createdAt).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}</span></div><span className="complaint-review-count" style={{whiteSpace:'nowrap'}}>Under review</span></div>
      <h4 className="v20-card-title" style={{margin:0}}>{item.hold==='privacy'?'Complaint awaiting review':item.hold==='classification'?'Classification review pending':'Department referral required'}</h4>
      <div style={{display:'flex',justifyContent:'flex-end'}}><button type="button" className="complaint-ops-primary" aria-expanded={selected===item.id} aria-label={'Review complaint '+item.referenceNumber} disabled={busy||preparing} onClick={()=>void openReview(item)}>{selected===item.id?'Close review':'Review'}</button></div>
      {selected===item.id&&<div style={{display:'grid',gap:12,borderTop:'1px solid var(--v20-glass-border)',paddingTop:16}}>
      <p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',margin:0}}>{preparing&&item.hold==='privacy'?'Recovering safe complaint description…':item.text}</p>
      {item.hold&&prepareNotice&&<p role="status" className="complaint-ops-muted">{prepareNotice}</p>}
      {item.hold?<p className="complaint-ops-muted">{item.hold==='privacy'?'Referral is blocked until a safe complaint description is available.':'Referral is blocked until the existing classification review is completed.'}</p>:<>
        <fieldset className="complaint-department-grid" disabled={busy}><legend>Choose up to two departments</legend>
          {(queue?.departments || []).map(dept => <label key={dept.id} className={`complaint-department-option ${labels.includes(dept.id) ? 'is-selected' : ''}`}>
            <input type="checkbox" checked={labels.includes(dept.id)} disabled={!labels.includes(dept.id) && labels.length >= 2} onChange={event => setLabels(current => event.target.checked ? [...current, dept.id] : current.filter(id => id !== dept.id))} /> {dept.name}
          </label>)}
        </fieldset>
        <div className="complaint-ops-actions"><button type="button" className="complaint-ops-secondary" disabled={busy} onClick={() => { setSelected(null); setLabels([]); }}>Cancel</button><button type="button" className="complaint-ops-primary" disabled={busy || labels.length === 0} onClick={() => void route()}>{busy ? 'Referring…' : 'Refer complaint'}</button></div>
      </>}
      </div>}
    </article>)}
    {queue && queue.total > PAGE_SIZE && <div style={{ display: 'flex', gap: 8 }}>
      <button type="button" disabled={busy || offset === 0} onClick={() => { setSelected(null); setOffset(v => Math.max(0, v - PAGE_SIZE)); }}>Previous</button>
      <button type="button" disabled={busy || offset + PAGE_SIZE >= queue.total} onClick={() => { setSelected(null); setOffset(v => v + PAGE_SIZE); }}>Next</button>
    </div>}
  </section>;
}
