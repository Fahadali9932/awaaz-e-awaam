import {useEffect,useState} from 'react';
import {supabase} from '../../lib/supabase';
type Photo={department:string;reviewedAt:string;url:string};
export function GuestResolutionProof({receipt,ur,version}:{receipt:string;ur:boolean;version:string}){
 const [photos,setPhotos]=useState<Photo[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState(false);
 useEffect(()=>{
  let active=true,running=false;
  const load=async()=>{if(!supabase||running||!active||document.visibilityState==='hidden')return;running=true;
   try{const {data,error:err}=await supabase.functions.invoke('guest-approved-evidence',{body:{receipt}});if(err||!Array.isArray(data?.photos))throw Error('Unavailable');if(active){setPhotos(data.photos);setError(false);}}
   catch{if(active)setError(true);}finally{running=false;if(active)setLoading(false);}
  };
  setPhotos([]);setLoading(true);void load();const timer=setInterval(()=>void load(),45000);const focus=()=>void load();window.addEventListener('focus',focus);document.addEventListener('visibilitychange',focus);
  return()=>{active=false;clearInterval(timer);window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',focus);};
 },[receipt,version]);
 return <section aria-label={ur?'تصدیق شدہ کام کا ثبوت':'Approved repair evidence'} className="rounded-2xl border border-[#E5E3E0] p-5 space-y-3">
  <h3 className="font-black text-base text-[#211C1C]">{ur?'تصدیق شدہ کام کا ثبوت':'Approved repair evidence'}</h3>
  {loading?<p className="text-sm">{ur?'لوڈ ہو رہا ہے':'Loading evidence…'}</p>:error?<p role="status" className="text-sm">{ur?'ثبوت عارضی طور پر دستیاب نہیں':'Evidence temporarily unavailable.'}</p>:photos.length===0?<p className="text-sm">{ur?'تصویر دستیاب نہیں':'No approved photo available.'}</p>:photos.map((photo,i)=><figure key={photo.department+i} className="space-y-2"><img src={photo.url} alt={ur?'تصدیق شدہ کام کی تصویر':'Department-approved completed work'} referrerPolicy="no-referrer" className="w-full max-h-80 object-contain rounded-xl bg-[#F3F0EC]"/><figcaption className="text-xs text-[#625D58]">{photo.department} · {new Date(photo.reviewedAt).toLocaleString(ur?'ur-PK':'en-PK',{timeZone:'Asia/Karachi',dateStyle:'medium',timeStyle:'short'})}</figcaption></figure>)}
 </section>;
}
