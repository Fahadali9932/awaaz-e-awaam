import { useState, type ReactNode } from 'react';
import { CheckCircle2, Clock3, RefreshCw } from 'lucide-react';
import { getDispatchLabel, getLifecycleCopy, getPublicWorkLabel, getTrackingStage, getTrackingDepartmentName, type GuestTrackingRecord } from '../../features/citizen/guestTrackingPresentation';

const labels: Record<string,[string,string]> = {
 submitted:['Complaint received','شکایت موصول ہو گئی'],
 assigned:['Sent to responsible department','متعلقہ محکمے کو بھیج دی گئی'], accepted:['Department accepted complaint','محکمے نے شکایت قبول کر لی'],
 in_progress:['Department action recorded','محکمانہ کارروائی درج ہو گئی'], officer_assigned:['Field officer assigned','فیلڈ افسر کو تفویض'],
 work_started:['Field work started','فیلڈ میں کام شروع ہو گیا'], evidence_submitted:['Work submitted for verification','کام تصدیق کے لیے پیش کر دیا گیا'],
 extension_requested:['Deadline extension requested','مدت میں توسیع کی درخواست'], extension_decided:['Deadline extension decision recorded','توسیع کا فیصلہ درج ہو گیا'], deadline_extended:['Deadline extended','آخری تاریخ میں توسیع'],
 work_verified:['Department verified work','محکمے نے کام کی تصدیق کر دی'], work_returned:['Work returned for further action','مزید کارروائی کے لیے واپس'],
 work_rejected:['Department task closed after review','محکمانہ کارروائی بند'], partly_resolved:['Partially resolved','جزوی طور پر حل شدہ'],
 resolved:['Complaint resolved','شکایت حل ہو گئی'], rejected:['Complaint rejected','شکایت مسترد ہو گئی'],
};
export function CitizenProgress({record,ur,refresh,onRefresh,stale=false,evidence}: {record:GuestTrackingRecord;ur:boolean;refresh?:boolean;onRefresh?:()=>void;stale?:boolean;evidence?:ReactNode}) {
 const [expanded,setExpanded]=useState(false);
 const copy=getLifecycleCopy(record,ur);
 const stage=getTrackingStage(record);
 const issues=['assigned','in_progress','partial','resolved'].includes(stage)?(record.public_issues||[]).filter(i=>i.department_name?.trim()&&['assigned','accepted','in_progress','partly_resolved','completed','resolved','rejected'].includes(i.status)).filter((i,n,all)=>all.findIndex(x=>x.department_id===i.department_id)===n).slice(0,2):[];
 const date=(s:string)=>{const d=new Date(s);return Number.isFinite(d.getTime())?(ur?d.toLocaleDateString('ur-PK',{timeZone:'Asia/Karachi',day:'numeric',month:'long',year:'numeric'})+' · '+d.toLocaleTimeString('ur-PK',{timeZone:'Asia/Karachi',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}):d.toLocaleString('en-PK',{timeZone:'Asia/Karachi',dateStyle:'medium',timeStyle:'short'})):''};
 // Routing decisions are operational metadata, not citizen-facing milestones.
 const internal=new Set(['under_review','review','needs_review','awaiting_review','pending_review','routing_review','routing_review_required','privacy_review','privacy_review_required','classification_review','manual_review','triage']);
 const receiptStates=new Set(['submitted','received','complaint_received','registered']);
 const normalized=(status:string)=>status.toLowerCase().trim().replace(/[\s-]+/g,'_');
 const source=(record.public_updates||[]).filter(e=>Number.isFinite(Date.parse(e.at)));
 const initial=source.filter(e=>receiptStates.has(normalized(e.status))).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at))[0];
 const review=source.filter(e=>internal.has(normalized(e.status))).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at))[0];
 const receiptAt=[record.submitted_at,initial?.at,review?.at,(stage==='review'||stage==='received')?record.updated_at:undefined].find(at=>at&&Number.isFinite(Date.parse(at)));
 const events=(stage==='review'||stage==='received')?[]:source.filter(e=>labels[normalized(e.status)]&&!internal.has(normalized(e.status))&&!receiptStates.has(normalized(e.status))).map(e=>({...e,status:normalized(e.status)}));
 if(receiptAt)events.push({status:'submitted',at:receiptAt,message:'Complaint received'});
 const sorted=events.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
 const updates=sorted.filter((e,i)=>{
   if(e.status==='in_progress'&&sorted.some(x=>['work_started','work_verified','evidence_submitted','work_returned'].includes(x.status)&&Math.abs(Date.parse(x.at)-Date.parse(e.at))<120000))return false;
   return !sorted.slice(0,i).some(x=>x.status===e.status&&(x.department||'')===(e.department||'')&&Math.abs(Date.parse(x.at)-Date.parse(e.at))<120000);
 });
 const visible=expanded?updates:updates.slice(0,5);
 return <section className={ur?'space-y-4 tracking-progress-urdu':'space-y-4'} dir={ur?'rtl':'ltr'} lang={ur?'ur':'en'} aria-label={ur?'شکایت کی پیش رفت':'Complaint progress'}>
   <div className="rounded-2xl border border-[#E4D8D6] bg-[#FAF6F5] p-5 sm:p-6">
     <div className="flex flex-wrap items-center justify-between gap-2"><p className="flex items-center gap-2 text-xs font-bold text-[#681822]"><CheckCircle2 className="size-4"/>{ur?'تصدیق شدہ تازہ صورتحال':'Current complaint status'}</p>{onRefresh&&<button type="button" disabled={refresh} onClick={onRefresh} className="inline-flex items-center gap-2 rounded-lg border border-[#D8CAC8] px-3 py-2 text-xs font-bold text-[#681822]"><RefreshCw className={'size-4 '+(refresh?'animate-spin':'')}/>{ur?'تازہ کریں':'Refresh'}</button>}</div>
     <p className="mt-2 text-[11px] text-[#625D58]">{ur?'خودکار اپ ڈیٹس فعال ہیں':'Updates automatically while this page is open'}</p>
     <h2 className="mt-3 text-2xl sm:text-3xl font-black tracking-tight text-[#211C1C]">{copy.title}</h2>
     <p className="mt-2 text-sm leading-relaxed text-[#514A45]">{copy.explanation}</p>
     <p className="mt-4 flex items-start gap-2 text-sm text-[#393230]"><Clock3 className="mt-0.5 size-4 shrink-0 text-[#681822]"/><span><strong>{ur?'اگلا مرحلہ:':'Next:'}</strong> {copy.next}</span></p>
     {stale&&<p role="status" className="mt-3 text-xs font-semibold text-[#815317]">{ur?'تازہ معلومات دستیاب نہیں۔ آخری تصدیق شدہ صورتحال دکھائی گئی ہے۔':'Refresh unavailable. Showing the last confirmed status.'}</p>}
   </div>
   {issues.length>0&&<section className="rounded-xl border border-[#E5E3E0] p-4 sm:p-5" aria-label={ur?'محکموں کی پیش رفت':'Department progress'}><h3 className="font-bold text-sm mb-3">{ur?'محکموں کی پیش رفت':'Assigned department'+(issues.length>1?'s':'')}</h3><div className={issues.length>1?"grid gap-3 sm:grid-cols-2":"grid gap-3"}>{issues.map(i=>{const work=record.public_work?.find(w=>w.department===i.department_id);const status=work?getPublicWorkLabel(work.status,ur):i.status==='completed'||i.status==='resolved'?(ur?'تصدیق شدہ':'Work verified'):i.status==='rejected'?(ur?'بند':'Closed'):i.status==='accepted'?(ur?'قبول شدہ':'Accepted'):(ur?'محکمے کو بھیج دی گئی':'Sent to department');return <div key={i.department_id} className="min-w-0 border border-[#E5E3E0] rounded-lg p-3"><p className="font-bold text-sm break-words"><bdi>{getTrackingDepartmentName(i.department_id,i.department_name,ur)}</bdi></p><p className="text-xs text-[#625D58] mt-1">{status}</p></div>;})}</div></section>}
   {evidence}
   <div className="rounded-2xl border border-[#E5E3E0] p-4 sm:p-5">
     <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-base font-black text-[#211C1C]">{ur?'پیش رفت کی تاریخ':'Complaint timeline'}</h3><span className="text-xs text-[#625D58]">{ur?'تازہ ترین پہلے':'Pakistan time'}</span></div>
     {updates.length ? <ol className="mt-4 space-y-0">{visible.map((e,i)=><li key={e.status+'-'+e.at+'-'+(e.department||'')+'-'+i} className="relative flex gap-3 pb-4 last:pb-0">
       {i<visible.length-1&&<span aria-hidden="true" className="absolute start-[11px] top-6 bottom-0 w-px bg-[#E5E3E0]"/>}
       <span aria-hidden="true" className={'relative mt-2 flex size-6 shrink-0 items-center justify-center rounded-full '+(i===0?'bg-[#681822] text-white':'bg-[#F3EBE8] text-[#681822]')}><CheckCircle2 className="size-3.5"/></span>
       <div className={"min-w-0 flex-1 rounded-xl px-3 py-2.5 "+(i===0?"bg-[#F7F0EE]":"bg-[#F8F7F5]")}><div className={ur?"flex flex-col items-start gap-1":"flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"}><p className="text-sm font-bold text-[#211C1C]">{e.status==='assigned' ? getDispatchLabel(record,ur,e.department) : labels[e.status]?.[ur?1:0] || (ur?'صورتحال کی تازہ معلومات':'Status update')}</p><time dateTime={e.at} className="text-xs text-[#625D58] tabular-nums" dir="auto"><bdi>{date(e.at)}</bdi></time></div>{e.department&&<p className="text-xs text-[#625D58] mt-1"><bdi>{getTrackingDepartmentName(record.public_issues?.find(issue=>issue.department_id===e.department||issue.department_name===e.department)?.department_id,e.department,ur)}</bdi></p>}</div>
     </li>)}</ol>:<p className="mt-3 text-sm text-[#625D58]">{ur?'ابھی کوئی مزید تصدیق شدہ پیش رفت نہیں۔':'No updates yet.'}</p>}
     {updates.length>5&&<button type="button" className="mt-4 text-sm font-bold text-[#681822]" onClick={()=>setExpanded(x=>!x)}>{expanded?(ur?'کم دکھائیں':'Show fewer updates'):(ur?'تمام پیش رفت':'Show all '+updates.length+' updates')}</button>}
   </div>
 </section>;
}
