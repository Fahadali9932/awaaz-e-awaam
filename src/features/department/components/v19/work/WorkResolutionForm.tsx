import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,RotateCcw,Send,MapPin} from 'lucide-react';
import {type DepartmentWorkOrder,type LocationVerificationResult,fieldOperations} from '../../../services/fieldOperations';
import type {HeadIndependentComplaintRow} from '../../../../../services/CaseOperationsService';
import {LiveWorkCamera} from './LiveWorkCamera';
import {readBestLocation,locationLabel,type FreshLocation} from './workLocation';
import '../complaint-operations.css';
type Gps={status:'idle'|'acquiring'|'error';message?:string}|{status:'acquired';position:FreshLocation;record:LocationVerificationResult};
export interface WorkResolutionFormProps {
 order:DepartmentWorkOrder;complaint?:HeadIndependentComplaintRow|null;onBack:()=>void;
 onSubmit:(orderId:string,evidenceFile:File,gps:{latitude:number;longitude:number;accuracy:number;distanceM?:number;verificationId?:string})=>Promise<void>;
 onOpenLightbox:(imageUrl:string)=>void;isLoading?:boolean;
}
export function WorkResolutionForm({order,complaint,onBack,onSubmit,onOpenLightbox}:WorkResolutionFormProps){
 const [photo,setPhoto]=useState<File|null>(null),[gps,setGps]=useState<Gps>({status:'idle'}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[now,setNow]=useState(Date.now());
 const stop=useRef<()=>void>(()=>{}),generation=useRef(0),lock=useRef(false);
 useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),1000);return()=>{clearInterval(t);generation.current++;stop.current();};},[]);
 function verify(){
  const id=++generation.current;stop.current();setGps({status:'acquiring'});setError('');
  stop.current=readBestLocation(async position=>{
   try{const record=await fieldOperations.verifyLocation({orderId:order.id,latitude:position.latitude,longitude:position.longitude,accuracy:position.accuracy,deviceTimestamp:position.timestamp});
   if(id===generation.current){setGps({status:'acquired',position,record});setNow(Date.now());}}
   catch{if(id===generation.current)setGps({status:'error',message:'Location could not be verified. Try again.'});}
  },message=>{if(id===generation.current)setGps({status:'error',message});});
 }
 const fresh=gps.status==='acquired'&&!!gps.record.verificationId&&Date.parse(gps.record.expiresAt)>now&&!gps.record.consumed;
 async function submit(e:React.FormEvent){
  e.preventDefault();if(lock.current||!photo||gps.status!=='acquired'||!fresh||Date.parse(gps.record.expiresAt)<=Date.now())return;
  lock.current=true;setBusy(true);setError('');
  try{await onSubmit(order.id,photo,{latitude:gps.position.latitude,longitude:gps.position.longitude,accuracy:gps.position.accuracy,distanceM:gps.record.distanceMeters,verificationId:gps.record.verificationId});}
  catch{setError('Work could not be submitted. Verify your location again and retry.');}
  finally{lock.current=false;setBusy(false);}
 }
 return <div className="work-resolution-shell" data-testid="work-resolution-form">
  <button type="button" className="v20-back-btn" data-testid="resolution-back-btn" onClick={onBack} disabled={busy}><ArrowLeft size={16}/> Back to complaint</button>
  <form className="v19-glass-card work-resolution-card" onSubmit={submit}>
   <header><small>REF #{complaint?.referenceNumber||order.anchor_complaint_id}</small><h2>Submit completed work</h2><p>{(complaint?.heading||order.case_label||'Complaint').replace(/\s+in\s+Not identified$/i,'')}</p></header>
   {complaint?.photoUrl&&<section><h3>1. Citizen photo</h3><button className="work-citizen-photo" type="button" onClick={()=>onOpenLightbox(complaint.photoUrl!)}><img src={complaint.photoUrl} alt="Citizen evidence thumbnail"/><span>View original photo</span></button></section>}
   <section><h3>{complaint?.photoUrl?'2.':'1.'} Completed work photo</h3><LiveWorkCamera disabled={busy} onPhoto={file=>{setPhoto(file);setError('');if(file)verify();}}/></section>
   <section><div className="work-location-heading"><h3>{complaint?.photoUrl?'3.':'2.'} Verify location</h3><button type="button" className="v20-field-btn secondary" data-testid="verify-location-btn" disabled={busy||gps.status==='acquiring'} onClick={verify}><RotateCcw size={14}/>{gps.status==='idle'?'Verify my location':'Verify again'}</button></div>
   <div className="work-location-panel" role="status">
   {gps.status==='idle'&&<p><MapPin size={15}/> Verify your current location.</p>}
   {gps.status==='acquiring'&&<p>Checking location…</p>}
   {gps.status==='error'&&<p>{gps.message}</p>}
   {gps.status==='acquired'&&<><strong className={gps.record.verified&&fresh?'work-location-ok':'work-location-warn'}>{fresh?locationLabel(gps.record.status,gps.record.distanceMeters):'Location expired. Verify again.'}</strong><p>Accuracy: ±{gps.position.accuracy.toFixed(1)} m</p>{fresh&&!gps.record.verified&&<p>{gps.record.status==='inconclusive_accuracy'?'Try again outdoors or on a GPS-enabled phone. You may also submit for HOD review.':'The HOD will review your location.'}</p>}</>}
   </div></section>
   {error&&<p role="alert" className="work-location-warn">{error}</p>}
   <footer className="work-form-actions"><button type="button" disabled={busy} onClick={onBack} className="v20-field-btn secondary">Cancel</button><button type="submit" disabled={!photo||!fresh||busy||gps.status==='acquiring'} data-testid="submit-for-verification-btn" className="v20-field-btn success"><Send size={16}/>{busy?'Submitting…':'Submit for verification'}</button></footer>
  </form>
 </div>;
}
