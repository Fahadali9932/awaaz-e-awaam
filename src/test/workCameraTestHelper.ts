import {vi} from 'vitest';
import {fireEvent,screen,waitFor} from '@testing-library/react';
import {fieldOperations} from '../features/department/services/fieldOperations';
export async function captureLiveWorkPhoto(accuracy=10,status:'verified'|'inconclusive_accuracy'='verified'){
 const stop=vi.fn(),track={stop},stream={getTracks:()=>[track]};
 const original=Object.getOwnPropertyDescriptor(navigator,'mediaDevices'),originalGeo=Object.getOwnPropertyDescriptor(navigator,'geolocation');
 Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:vi.fn().mockResolvedValue(stream)}});
 Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition:(success:PositionCallback)=>success({coords:{latitude:24.8765,longitude:67.0234,accuracy},timestamp:Date.now()} as GeolocationPosition)}});
 const play=vi.spyOn(HTMLMediaElement.prototype,'play').mockResolvedValue(undefined);
 const context=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({drawImage:vi.fn()} as unknown as CanvasRenderingContext2D);
 const blob=vi.spyOn(HTMLCanvasElement.prototype,'toBlob').mockImplementation(cb=>cb(new Blob(['camera-test'],{type:'image/jpeg'})));
 const verify=vi.spyOn(fieldOperations,'verifyLocation').mockImplementation(async p=>({verificationId:'fixture-token',orderId:p.orderId,verified:status==='verified',status,distanceMeters:.4,accuracyMeters:accuracy,verifiedAt:new Date().toISOString(),expiresAt:new Date(Date.now()+300000).toISOString(),consumed:false,message:''}));
 try{
  fireEvent.click(screen.getByRole('button',{name:'Open camera'}));
  const video=await screen.findByLabelText('Live camera preview');Object.defineProperty(video,'videoWidth',{configurable:true,value:640});Object.defineProperty(video,'videoHeight',{configurable:true,value:480});await waitFor(()=>{fireEvent.loadedData(video);expectReady();});
  fireEvent.click(screen.getByRole('button',{name:'Take photo'}));
  await screen.findByAltText('Completed work evidence preview');
  await waitFor(()=>{if((screen.getByTestId('submit-for-verification-btn') as HTMLButtonElement).disabled)throw Error('not ready');});
 } finally{play.mockRestore();context.mockRestore();blob.mockRestore();verify.mockRestore();if(original)Object.defineProperty(navigator,'mediaDevices',original);else Reflect.deleteProperty(navigator,'mediaDevices');if(originalGeo)Object.defineProperty(navigator,'geolocation',originalGeo);else Reflect.deleteProperty(navigator,'geolocation');}
}
function expectReady(){if((screen.getByRole('button',{name:'Take photo'}) as HTMLButtonElement).disabled)throw Error('Camera not ready');}
