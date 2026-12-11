import { handleStaffRequest,type StaffRuntime } from '../../../server/staff-session/runtime';
// Measure successful authentication without exposing credentials or account details.
export const onRequest=async(context:{request:Request;env:StaffRuntime})=>{
 const started=performance.now();
 const response=await handleStaffRequest(context.request,context.env);
 if(response.ok&&context.request.method==='POST'&&/^\/api\/staff\/(head|officer|admin)\/(login|verify)$/.test(new URL(context.request.url).pathname)){
  response.headers.set('Server-Timing','auth-handler;dur='+Math.round(performance.now()-started));
 }
 return response;
};
