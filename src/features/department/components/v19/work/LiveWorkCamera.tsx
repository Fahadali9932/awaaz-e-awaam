import {useEffect,useRef,useState} from 'react';
import {Camera,RotateCcw} from 'lucide-react';
export function LiveWorkCamera({onPhoto,disabled}:{onPhoto:(file:File|null)=>void;disabled:boolean}){
 const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),generation=useRef(0);
 const [opening,setOpening]=useState(false),[live,setLive]=useState(false),[ready,setReady]=useState(false),[preview,setPreview]=useState<string|null>(null),[error,setError]=useState(''),[capturing,setCapturing]=useState(false);
 const stop=()=>{stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;};
 useEffect(()=>()=>{generation.current++;stream.current?.getTracks().forEach(t=>t.stop());},[]);
 useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview);},[preview]);
 async function open(){
  if(disabled||opening)return;
  const id=++generation.current;stop();setError('');setPreview(null);onPhoto(null);setReady(false);setOpening(true);setLive(true);
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera unavailable');
   const next=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:960}}});
   if(id!==generation.current){next.getTracks().forEach(t=>t.stop());return;}
   stream.current=next;
   if(!video.current)throw Error('Camera unavailable');
   video.current.srcObject=next;await video.current.play();
   if(id===generation.current)setReady(video.current.readyState>=2&&video.current.videoWidth>0);
  }catch{if(id===generation.current){stop();setLive(false);setError('Camera unavailable. Allow camera access or use a device with a camera.');}}
  finally{if(id===generation.current)setOpening(false);}
 }
 async function take(){
  const v=video.current;if(disabled||capturing||!v||!stream.current||!ready||v.videoWidth<1||v.videoHeight<1)return;
  const id=generation.current;setCapturing(true);setError('');
  try{
   const canvas=document.createElement('canvas');const scale=Math.min(1,1280/Math.max(v.videoWidth,v.videoHeight));canvas.width=Math.max(1,Math.round(v.videoWidth*scale));canvas.height=Math.max(1,Math.round(v.videoHeight*scale));
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('Capture failed');ctx.drawImage(v,0,0,canvas.width,canvas.height);
   let blob:Blob|null=null;
   for(const quality of [.88,.75,.6,.45,.3]){blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));if(blob&&blob.size<=1024*1024)break;}
   if(!blob||!blob.size||blob.size>1024*1024)throw Error('Capture failed');
   if(id!==generation.current)return;
   const photo=new File([blob],'work-camera-'+Date.now()+'.jpg',{type:'image/jpeg'});setPreview(URL.createObjectURL(photo));stop();setLive(false);setReady(false);onPhoto(photo);
  }catch{if(id===generation.current)setError('Could not take the photo. Try again.');}
  finally{if(id===generation.current)setCapturing(false);}
 }
 function cancel(){generation.current++;stop();setOpening(false);setCapturing(false);setLive(false);setReady(false);}
 return <div className="work-camera-panel">
  {live?<><video ref={video} autoPlay muted playsInline onLoadedData={()=>setReady(Boolean(video.current?.videoWidth))} aria-label="Live camera preview"/><div className="work-form-actions"><button type="button" className="v20-field-btn secondary" onClick={cancel}>Cancel camera</button><button type="button" className="v20-field-btn primary" disabled={!ready||opening||capturing||disabled} onClick={()=>void take()}><Camera size={16}/> Take photo</button></div></>:preview?<><img src={preview} alt="Completed work evidence preview"/><button type="button" disabled={disabled} className="v20-field-btn secondary" onClick={()=>void open()}><RotateCcw size={15}/> Retake photo</button></>:<button type="button" disabled={disabled} className="v20-field-btn primary" onClick={()=>void open()}><Camera size={18}/> Open camera</button>}
  {error&&<p role="alert">{error}</p>}
 </div>;
}