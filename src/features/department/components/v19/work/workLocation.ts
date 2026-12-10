import {WORK_LOCATION_TARGET_ACCURACY_M,WORK_LOCATION_TIMEOUT_MS} from '../../../services/workLocationPolicy';
export type LocationSample = {latitude:number;longitude:number;accuracy:number;timestamp:number};
export type FreshLocation = LocationSample & {samples?:LocationSample[]};
export function readBestLocation(onResult:(p:FreshLocation)=>void,onError:(message:string)=>void):()=>void{
 const geo=navigator.geolocation;
 if(!geo){onError('Location is unavailable on this device.');return ()=>{};}
 let done=false,best:LocationSample|undefined,watch:number|undefined;
 const samples:LocationSample[]=[];
 let timer:ReturnType<typeof setTimeout>|undefined,poll:ReturnType<typeof setInterval>|undefined;
 const stop=()=>{done=true;if(timer!==undefined)clearTimeout(timer);if(poll!==undefined)clearInterval(poll);if(watch!==undefined)geo.clearWatch?.(watch);};
 const finish=()=>{if(done)return;const result=best;stop();if(result)onResult({...result,samples:[...samples]});else onError('Could not get a fresh location. Try again.');};
 const sample=(position:GeolocationPosition)=>{
  if(done)return;
  const {latitude,longitude,accuracy}=position.coords;
  if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||!Number.isFinite(accuracy)||accuracy<=0||accuracy>500||!Number.isFinite(position.timestamp)||Math.abs(Date.now()-position.timestamp)>30000)return;
  const reading={latitude,longitude,accuracy,timestamp:position.timestamp};
  if(!best||accuracy<best.accuracy)best=reading;
  const existing=samples.findIndex(s=>s.timestamp===reading.timestamp);
  if(existing>=0){if(reading.accuracy<samples[existing].accuracy)samples[existing]=reading;}
  else if(samples.length<12)samples.push(reading);
  if(best&&!samples.some(s=>s.timestamp===best?.timestamp))samples[samples.length-1]=best;
  if(accuracy<=WORK_LOCATION_TARGET_ACCURACY_M)finish();
 };
 const failure=(e:GeolocationPositionError)=>{if(done)return;if(e.code===1){stop();onError('Allow location access and try again.');}else if(typeof geo.watchPosition!=='function')finish();};
 timer=setTimeout(finish,WORK_LOCATION_TIMEOUT_MS);
 const options={enableHighAccuracy:true,maximumAge:0,timeout:WORK_LOCATION_TIMEOUT_MS};
 try{if(typeof geo.watchPosition==='function'){watch=geo.watchPosition(sample,failure,options);if(done&&watch!==undefined)geo.clearWatch?.(watch);
 if(!done&&typeof geo.getCurrentPosition==='function')poll=setInterval(()=>{if(!done)geo.getCurrentPosition(sample,()=>{},{...options,timeout:2500});},2000);}else geo.getCurrentPosition(p=>{sample(p);finish();},failure,options);}catch{stop();onError('Could not get your location. Try again.');}
 return stop;
}
export function locationLabel(verified:boolean):string{
 return verified?'Verified':'Not verified';
}
