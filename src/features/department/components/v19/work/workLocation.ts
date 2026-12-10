import {WORK_LOCATION_RADIUS_M,WORK_LOCATION_MAX_ACCURACY_M,WORK_LOCATION_TIMEOUT_MS,WORK_LOCATION_SETTLE_MS} from '../../../services/workLocationPolicy';
export type FreshLocation = {latitude:number;longitude:number;accuracy:number;timestamp:number};
export function readBestLocation(onResult:(p:FreshLocation)=>void,onError:(message:string)=>void):()=>void{
 const geo=navigator.geolocation;
 if(!geo){onError('Location is unavailable on this device.');return ()=>{};}
 let done=false,best:FreshLocation|undefined,watch:number|undefined;
 let timer:ReturnType<typeof setTimeout>|undefined,settle:ReturnType<typeof setTimeout>|undefined;
 const stop=()=>{done=true;if(timer!==undefined)clearTimeout(timer);if(settle!==undefined)clearTimeout(settle);if(watch!==undefined)geo.clearWatch?.(watch);};
 const finish=()=>{if(done)return;const result=best;stop();if(result)onResult(result);else onError('Could not get a fresh location. Try again.');};
 const sample=(position:GeolocationPosition)=>{
  if(done)return;
  const {latitude,longitude,accuracy}=position.coords;
  if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||!Number.isFinite(accuracy)||accuracy<=0||accuracy>500||!Number.isFinite(position.timestamp)||Math.abs(Date.now()-position.timestamp)>30000)return;
  if(!best||accuracy<best.accuracy)best={latitude,longitude,accuracy,timestamp:position.timestamp};
  if(accuracy<=WORK_LOCATION_MAX_ACCURACY_M)finish();
  else if(settle===undefined)settle=setTimeout(finish,WORK_LOCATION_SETTLE_MS);
 };
 const failure=(e:GeolocationPositionError)=>{if(done)return;if(e.code===1){stop();onError('Allow location access and try again.');}else if(best)finish();else if(typeof geo.watchPosition!=='function'){stop();onError('Could not get your location. Try again.');}};
 timer=setTimeout(finish,WORK_LOCATION_TIMEOUT_MS);
 const options={enableHighAccuracy:true,maximumAge:0,timeout:WORK_LOCATION_TIMEOUT_MS};
 try{if(typeof geo.watchPosition==='function'){watch=geo.watchPosition(sample,failure,options);if(done&&watch!==undefined)geo.clearWatch?.(watch);}else geo.getCurrentPosition(p=>{sample(p);finish();},failure,options);}catch{stop();onError('Could not get your location. Try again.');}
 return stop;
}
export function locationLabel(status:string,distance?:number):string{
 const measured=typeof distance==='number'&&Number.isFinite(distance)?' · '+distance.toFixed(1)+' m from site':'';
 if(status==='verified')return 'Location verified'+measured;
 if(status==='inconclusive_accuracy')return 'Location recorded · limited accuracy'+measured;
 if(status==='outside_radius')return 'Outside '+WORK_LOCATION_RADIUS_M+' m radius'+measured;
 if(status==='no_baseline')return 'Complaint location unavailable';
 return 'Location not verified';
}
