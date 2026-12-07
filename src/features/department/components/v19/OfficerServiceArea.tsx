import { useState } from 'react';
import { supabase } from '../../../../lib/supabase';
export function OfficerServiceArea({departmentId,officerId,initialArea,onSaved}:{departmentId:string;officerId:string;initialArea?:string|null;onSaved:()=>void}){
 const [area,setArea]=useState(initialArea||''),[saving,setSaving]=useState(false),[message,setMessage]=useState('');
 async function save(){
  if(!supabase||saving||area.trim().length<2)return;
  setSaving(true);setMessage('');
  try{const {data,error}=await supabase.rpc('v40_set_officer_area',{p_department:departmentId,p_officer:officerId,p_area:area.trim()});
   if(error||data?.success!==true)throw new Error('Not saved');setMessage('Service area updated.');onSaved();
  }catch{setMessage('Service area could not be saved.');}finally{setSaving(false);}
 }
 return <section className="v19-glass-card" style={{padding:18,display:'grid',gap:10}}>
  <h3 style={{margin:0}}>Assigned service area</h3><label>Area / district<input type="text" maxLength={120} value={area} disabled={saving} onChange={e=>setArea(e.target.value)} style={{display:'block',width:'100%'}}/></label>
  <button type="button" className="v19-nav-tab" disabled={saving||area.trim().length<2} onClick={()=>void save()}>Save service area</button>{message&&<p role="status">{message}</p>}
 </section>;
}
