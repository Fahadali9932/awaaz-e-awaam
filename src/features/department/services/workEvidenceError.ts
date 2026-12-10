export class WorkEvidenceError extends Error {
 constructor(message:string){super(message);this.name='WorkEvidenceError';}
}
export async function workEvidenceFailure(error:unknown,data:unknown):Promise<WorkEvidenceError>{
 const response=(error as {context?:{status?:number;clone?:()=>Response}}|null)?.context;
 let code=(data as {code?:string}|null)?.code;
 if(response?.clone){try{const body=await response.clone().json();if(typeof body?.code==='string')code=body.code;}catch{/* Never expose raw server errors. */}}
 const status=response?.status;
 if(code==='LOCATION_TOKEN_INVALID')return new WorkEvidenceError('Location expired or changed. Verify again.');
 if(code==='PHOTO_UPLOAD_FAILED')return new WorkEvidenceError('Photo upload failed. Try submitting again.');
 if(code==='PROOF_SAVE_FAILED')return new WorkEvidenceError('Work could not be saved. Refresh and check its status.');
 if(code==='OUTSIDE_SINDH')return new WorkEvidenceError('Location is outside the service area.');
 if(code==='INVALID_COORDINATES'||code==='LOCATION_REQUIRED')return new WorkEvidenceError('Invalid location. Verify again.');
 if(status===401||status===403)return new WorkEvidenceError('Access unavailable. Sign in again or check your assignment.');
 if(status===413||status===400)return new WorkEvidenceError('Evidence rejected. Retake the photo or contact your HOD.');
 return new WorkEvidenceError('Submission failed. Try again.');
}
