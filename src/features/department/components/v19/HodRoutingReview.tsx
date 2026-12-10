import './complaint-operations.css';
import { useEffect, useRef, useState } from 'react';
import { supabase } from '../../../../lib/supabase';

type Queue = { total: number; departments: { id: string; name: string }[]; items: { id: string; referenceNumber: string; text: string; createdAt: string; hold?: 'privacy'|'classification'|null; reason?: string }[] };
const PAGE_SIZE = 50;

export function HodRoutingReview({ departmentId,onRouted,onCount }: { departmentId:string; onRouted: () => void; onCount?: (n:number)=>void }) {
  const countRef=useRef(onCount);countRef.current=onCount;
  const [queue, setQueue] = useState<Queue | null>(null);
  const [offset, setOffset] = useState(0);
  const [reload, setReload] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [labels, setLabels] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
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
  async function route() {
    if (!supabase || !selected || busy || labels.length < 1 || labels.length > 2) return;
    setBusy(true); setError(''); setSuccess('');
    try {
      const { data, error: failure } = await supabase.rpc('v43_hod_route_complaint', { p_department:departmentId,p_complaint: selected, p_departments: labels });
      if (failure || data?.success !== true) throw new Error('Routing not confirmed');
      setSelected(null); setLabels([]); setSuccess('Complaint routed successfully.'); setOffset(0); setReload(v => v + 1); onRouted();
    } catch { setError('Routing was not confirmed. Refresh and check the complaint before retrying.'); }
    finally { setBusy(false); }
  }

  return <section className="v19-glass-card complaint-review-panel" aria-label="Complaints needing routing review">
    <header className="complaint-review-header"><h2>Routing review</h2><span className="complaint-review-count">{queue?.total ?? '—'}</span></header>
    <p className="complaint-ops-muted">Review unassigned complaints and choose up to two responsible departments. Restricted records are listed without private text.</p>
    {error && <p role="alert">{error} <button type="button" onClick={() => setReload(v => v + 1)}>Refresh</button></p>}
    {success && <p role="status">{success}</p>}
    {!queue && !error && <p role="status">Loading routing queue…</p>}
    {queue?.items.length === 0 && <p>No complaints need routing review on this page.</p>}
    {queue?.items.map(item => <article key={item.id} className="complaint-review-item">
      <strong>{item.referenceNumber}</strong> <span className="complaint-ops-muted">{item.hold==='privacy'?'Privacy review required':item.hold==='classification'?'Classification review pending':'Awaiting routing'}</span>
      <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{item.text}</p>
      {item.hold?<p className="complaint-ops-muted">{item.hold==='privacy'?'Assignment is blocked until a safe complaint description is available.':'Assignment is blocked until the existing classification review is completed.'}</p>:<button type="button" className="complaint-ops-secondary" disabled={busy} onClick={() => { setSelected(item.id); setLabels([]); }}>Review complaint</button>}
      {selected === item.id && !item.hold && <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
        <fieldset className="complaint-department-grid" disabled={busy}><legend>Choose up to two departments</legend>
          {queue.departments.map(dept => <label key={dept.id} className={`complaint-department-option ${labels.includes(dept.id) ? 'is-selected' : ''}`}>
            <input type="checkbox" checked={labels.includes(dept.id)} disabled={!labels.includes(dept.id) && labels.length >= 2} onChange={event => setLabels(current => event.target.checked ? [...current, dept.id] : current.filter(id => id !== dept.id))} /> {dept.name}
          </label>)}
        </fieldset>
        <div className="complaint-ops-actions"><button type="button" className="complaint-ops-secondary" disabled={busy} onClick={() => { setSelected(null); setLabels([]); }}>Cancel</button><button type="button" className="complaint-ops-primary" disabled={busy || labels.length === 0} onClick={() => void route()}>{busy ? 'Assigning…' : 'Confirm department assignment'}</button></div>
      </div>}
    </article>)}
    {queue && queue.total > PAGE_SIZE && <div style={{ display: 'flex', gap: 8 }}>
      <button type="button" disabled={busy || offset === 0} onClick={() => { setSelected(null); setOffset(v => Math.max(0, v - PAGE_SIZE)); }}>Previous</button>
      <button type="button" disabled={busy || offset + PAGE_SIZE >= queue.total} onClick={() => { setSelected(null); setOffset(v => v + PAGE_SIZE); }}>Next</button>
    </div>}
  </section>;
}
