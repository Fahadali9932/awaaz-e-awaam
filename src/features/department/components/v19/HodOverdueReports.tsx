import React, { useEffect, useState } from 'react';
import { supabase } from '../../../../lib/supabase';
type Report = { id: string; referenceNumber: string; officerName: string; rating: number; note: string; createdAt: string };
export function HodOverdueReports({ departmentId }: { departmentId: string }) {
  const [rows,setRows]=useState<Report[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState(false);
  const [reload,setReload]=useState(0);
  useEffect(()=>{
    let active=true;setLoading(true);setRows([]);setError(false);
    if(!supabase){setLoading(false);setError(true);return;}
    const client=supabase;
    async function load(){
      try{const {data,error:failure}=await client.rpc('v39_hod_overdue_reports',{p_department:departmentId});
        if(failure||!Array.isArray(data))throw new Error('Unavailable');
        if(active){setRows(data);setError(false);}
      }catch{if(active)setError(true);}
      finally{if(active)setLoading(false);}
    }
    void load();const timer=setInterval(()=>void load(),15000);
    return()=>{active=false;clearInterval(timer);};
  },[departmentId,reload]);
  return <section className="v19-glass-card" style={{padding:20,display:'grid',gap:12}} aria-label="Officer service reports">
    <h2 style={{fontSize:22,fontWeight:900,margin:0}}>Officer service reports</h2>
    <p>Citizen reports for assignments unresolved at least 48 hours after the authorized deadline.</p>
    {loading&&<p role="status">Loading reports…</p>}
    {error&&<p role="alert">Reports are unavailable. <button type="button" onClick={()=>setReload(n=>n+1)}>Retry</button></p>}
    {!loading&&!error&&!rows.length&&<p>No overdue officer reports.</p>}
    {rows.map(r=><article key={r.id} style={{border:'1px solid var(--v20-glass-border)',borderRadius:12,padding:14}}>
      <strong>{r.referenceNumber} · {r.officerName}</strong><p aria-label={r.rating+' out of 5 stars'}>{'★'.repeat(r.rating)}{'☆'.repeat(5-r.rating)}</p>
      <p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{r.note}</p><small>{new Date(r.createdAt).toLocaleString('en-PK',{timeZone:'Asia/Karachi'})}</small>
    </article>)}
  </section>;
}
