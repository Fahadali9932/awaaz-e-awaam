import { useEffect, useState } from 'react';
import { supabase } from '../../../../lib/supabase';

type Queue = { total: number; departments: { id: string; name: string }[]; items: { id: string; referenceNumber: string; text: string; createdAt: string }[] };
const PAGE_SIZE = 50;

export function HodRoutingReview({ departmentId,onRouted }: { departmentId:string; onRouted: () => void }) {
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
    setQueue(null);
    if (!supabase) { setError('Routing service unavailable.'); return; }
    const client = supabase;
    let pending = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = async () => {
      if (!active || pending) return;
      pending = true;
      try {
        const { data, error: failure } = await client.rpc('v43_hod_routing_queue', { p_department: departmentId, p_offset: offset });
        if (!active) return;
        if (failure || !data || !Array.isArray(data.items) || !Array.isArray(data.departments)) throw new Error('Queue unavailable');
        setError(''); setQueue(data as Queue);
      } catch {
        if (active) setError('Unable to update the routing review queue.');
      } finally {
        pending = false;
        if (active) timer = setTimeout(() => void refresh(), 10000);
      }
    };
    const onFocus = () => { if (!pending && active) { clearTimeout(timer); void refresh(); } };
    void refresh();
    window.addEventListener('focus', onFocus);
    return () => { active = false; clearTimeout(timer); window.removeEventListener('focus', onFocus); };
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
  return <section className="v19-glass-card" aria-label="Complaints needing routing review" style={{ padding: 20, display: 'grid', gap: 12 }}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
      <h2 style={{ fontSize: 21, fontWeight: 800, margin: 0 }}>Routing review</h2>
      <span style={{ fontSize: 12, fontWeight: 700, padding: '6px 12px', border: '1px solid currentColor', borderRadius: 99 }}>{queue ? queue.total : '—'} awaiting review</span>
    </div>
    <p style={{ margin: 0, fontSize: 13, opacity: 0.82 }}>Review complaints that require departmental confirmation.</p>
    {error && <p role="alert">{error} <button type="button" onClick={() => setReload(v => v + 1)}>Refresh</button></p>}
    {success && <p role="status">{success}</p>}
    {!queue && !error && <p role="status">Loading routing queue…</p>}
    {queue?.items.length === 0 && <p>No complaints need routing review on this page.</p>}
    {queue?.items.map(item => <article key={item.id} style={{ padding: 14, border: '1px solid var(--v20-glass-border)', borderRadius: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 13 }}>{item.referenceNumber}</strong>
        <span style={{ fontSize: 11, fontWeight: 700, padding: '4px 8px', border: '1px solid currentColor', borderRadius: 99 }}>Under review</span>
      </div>
      <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', lineHeight: 1.6, margin: '10px 0' }}>{item.text}</p>
      <button type="button" className="v19-nav-tab" style={{ minHeight: 44, border: '1px solid var(--v20-glass-border)', borderRadius: 10, padding: '8px 16px' }} disabled={busy} onClick={() => { setSelected(item.id); setLabels([]); }}>Review complaint</button>
      {selected === item.id && <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
        <fieldset disabled={busy}><legend>Choose up to two departments</legend>
          {queue.departments.map(dept => <label key={dept.id} style={{ display: 'block', padding: 4 }}>
            <input type="checkbox" checked={labels.includes(dept.id)} disabled={!labels.includes(dept.id) && labels.length >= 2} onChange={event => setLabels(current => event.target.checked ? [...current, dept.id] : current.filter(id => id !== dept.id))} /> {dept.name}
          </label>)}
        </fieldset>
        <button type="button" className="v19-nav-tab" disabled={busy || labels.length === 0} onClick={() => void route()}>Confirm department assignment</button>
        <button type="button" disabled={busy} onClick={() => { setSelected(null); setLabels([]); }}>Cancel</button>
      </div>}
    </article>)}
    {queue && queue.total > PAGE_SIZE && <div style={{ display: 'flex', gap: 8 }}>
      <button type="button" disabled={busy || offset === 0} onClick={() => { setSelected(null); setOffset(v => Math.max(0, v - PAGE_SIZE)); }}>Previous</button>
      <button type="button" disabled={busy || offset + PAGE_SIZE >= queue.total} onClick={() => { setSelected(null); setOffset(v => v + PAGE_SIZE); }}>Next</button>
    </div>}
  </section>;
}
