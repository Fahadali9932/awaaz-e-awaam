import { privateResponseHeaders } from '../citizen-session/security';
import type { StaffSessionService,StaffScope } from './core';
import type { SupabaseStaffProvider } from './provider';
const READ_TABLES=new Set(['departments','profiles','department_memberships','department_access_requests','access_audit_log','complaints','complaint_issues','complaint_geo_points','complaint_evidence','complaint_timeline_events','department_work_orders','department_work_order_reports','department_work_evidence','department_work_events','department_work_feedback','department_work_closure_reviews','officer_ranking_events','officer_profile_details','work_order_deadline_history','staff_notifications','officer_warnings','officer_activity_heartbeats','ai_classification_reviews','v23_operational_cases_view']);
const RPC=new Set(['is_main_admin','get_active_staff_department','v16_staff_operational_access','approve_access_request','reject_access_request','revoke_staff_access','admin_decide_ai_classification_review','admin_reassign_complaint','get_ai_classification_review_queue','staff_flag_ai_classification_review','staff_accept_department_report_batch','staff_accept_incident_case_reports','staff_override_complaint_priority','staff_review_and_assign_complaint','staff_update_complaint_status','v1318_assign_work','v1318_close_verified_order','v1318_decide_extension','v1318_department_team','v1318_request_extension','v1318_review_proof','v1318_set_staff_role','v1318_start_work','v16_attach_report_to_work_order','v16_create_work_order_with_advisory','v16_department_officers','v16_detach_report_from_work_order','v16_find_candidate_orders','v16_reassign_work_order_officer','v19_approve_resolution','v19_extend_deadline','v19_issue_warning','v19_return_correction','v19_start_work_order','v23_record_officer_heartbeat','v23_review_officer_profile_photo','v23_submit_officer_profile_photo','v23_verify_work_location','v31_assert_credential_stepup','v31_remove_officer','v36_show_staff_credentials','v37_assign_unclassified','v37_unclassified_queue','v38_hod_route_complaint','v38_hod_routing_queue','v38_hod_transfer_complaint','v39_hod_overdue_reports','v40_decide_false_flag','v40_flag_false_complaint','v40_hod_false_flags','v40_hod_officer_areas','v40_officer_flags','v40_set_officer_area','v42_flag_report','v42_hod_transfer_complaint','v42_officer_flag_targets','v43_hod_route_complaint','v43_hod_routing_queue','v43_my_officer_scorecard','v46_review_overdue_report','v49_verify_work_location','v52_hod_review_count','v52_hod_routing_queue','v53_hod_can_prepare_review','v55_approve_resolution','v55_close_complaint','v55_reject_scope','v56_security_metrics']);
const ADMIN_ONLY=new Set(['approve_access_request','reject_access_request','revoke_staff_access','admin_decide_ai_classification_review','admin_reassign_complaint','v37_assign_unclassified','v37_unclassified_queue','v56_security_metrics']);
const HEAD_ONLY=new Set(['v31_assert_credential_stepup','v31_remove_officer','v36_show_staff_credentials','v40_set_officer_area','v43_hod_route_complaint','v43_hod_routing_queue','v52_hod_review_count','v52_hod_routing_queue','v53_hod_can_prepare_review','v42_hod_transfer_complaint','v55_approve_resolution','v55_close_complaint','v55_reject_scope','v23_review_officer_profile_photo']);
const BUCKETS=new Set(['complaint-evidence-private','department-work-proof-private','staff-profile-photos-private']);
type Route={kind:'read'|'write'|'rpc'|'edge'|'sign'|'upload';name:string;max:number};
const safePart=(p:string)=>/^[A-Za-z0-9_.-]{1,150}$/.test(p)&&p!=='.'&&p!=='..';
const safeObject=(p:string)=>p.length<=512&&p.split('/').every(safePart);
export function staffProxyRoute(path:string,method:string,scope:StaffScope):Route|null{
 if(!path.startsWith('/')||path.includes('//')||path.length>1024)return null;
 const p=path.slice(1).split('/');if(!p.every(safePart))return null;
 if(p[0]==='rest'&&p[1]==='v1'){
  if(p.length===3&&READ_TABLES.has(p[2])&&['GET','HEAD'].includes(method))return {kind:'read',name:p[2],max:0};
  if(p.length===3&&((p[2]==='staff_notifications'&&method==='PATCH')||(p[2]==='officer_activity_heartbeats'&&method==='POST'&&scope.role==='officer')||(p[2]==='department_memberships'&&method==='PATCH'&&scope.role==='admin')))return {kind:'write',name:p[2],max:8192};
  if(p.length===4&&p[2]==='rpc'&&method==='POST'&&RPC.has(p[3])&&(!ADMIN_ONLY.has(p[3])||scope.role==='admin')&&(!HEAD_ONLY.has(p[3])||scope.role==='head'))return {kind:'rpc',name:p[3],max:65536};
 }
 if(p[0]==='functions'&&p[1]==='v1'&&p.length===3&&method==='POST'){
  if(p[2]==='manage-department-officers'&&scope.role==='head'||p[2]==='prepare-hod-review'&&scope.role==='head'||p[2]==='provision-department-staff'&&scope.role==='admin')return {kind:'edge',name:p[2],max:65536};
  if(p[2]==='upload-department-work-proof'&&scope.role==='officer')return {kind:'edge',name:p[2],max:2_150_000};
 }
 if(p[0]==='storage'&&p[1]==='v1'&&p[2]==='object'&&method==='POST'){
  if(p[3]==='sign'&&BUCKETS.has(p[4])&&p.slice(5).join('/').length<=512)return {kind:'sign',name:p[4],max:65536};
  if(p[3]==='staff-profile-photos-private'&&p.length>=5&&scope.role==='officer'&&safeObject(p.slice(4).join('/')))return {kind:'upload',name:p[3],max:2_150_000};
 }
 return null;
}
function json(body:unknown,status:number){const h=privateResponseHeaders();h.set('Content-Type','application/json; charset=utf-8');return new Response(JSON.stringify(body),{status,headers:h});}
async function bounded(req:Request,max:number):Promise<Uint8Array<ArrayBuffer>|null>{
 if(!req.body||Number(req.headers.get('content-length')||0)>max)return null;
 const reader=req.body.getReader();const chunks:Uint8Array[]=[];let size=0;
 try{while(true){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>max){await reader.cancel();return null;}chunks.push(r.value);}}finally{reader.releaseLock();}
 const out=new Uint8Array(size);let offset=0;for(const c of chunks){out.set(c,offset);offset+=c.byteLength;}return out;
}
function hasProviderTokens(value:unknown,depth=0):boolean{
 if(depth>40)return true;
 if(!value||typeof value!=='object')return false;
 if(Array.isArray(value))return value.some(x=>hasProviderTokens(x,depth+1));
 return Object.entries(value).some(([k,v])=>['access_token','refresh_token','provider_token','provider_refresh_token','id_token','encrypted_tokens'].includes(k.toLowerCase())||hasProviderTokens(v,depth+1));
}
function pendingReadAllowed(route:Route,url:URL,identity:{id:string;department:string|null}){
 if(route.kind!=='read')return false;
 const query=url.searchParams;
 if(route.name==='profiles')return query.get('id')==='eq.'+identity.id&&/^(?:role|id|full_name|email)(?:,(?:role|id|full_name|email))*$/.test(query.get('select')??'');
 if(route.name==='department_memberships')return query.get('user_id')==='eq.'+identity.id&&query.get('department_id')==='eq.'+identity.department&&/^(?:id|staff_role|status|must_change_password|department_id)(?:,(?:id|staff_role|status|must_change_password|department_id))*$/.test(query.get('select')??'');
 return false;
}
export async function handleStaffProxy(req:Request,scope:StaffScope,identifier:string|null,service:StaffSessionService,provider:SupabaseStaffProvider):Promise<Response>{
 const url=new URL(req.url);
 const prefix='/api/staff/'+scope.role+'/proxy';
 if(!url.pathname.startsWith(prefix+'/')||url.search.length>8192)return json({message:'Invalid staff request'},400);
 const path=url.pathname.slice(prefix.length),route=staffProxyRoute(path,req.method,scope);
 if(!route)return json({message:'Staff operation not permitted',code:'42501'},403);
 for(const name of ['Accept-Profile','Content-Profile'])if(req.headers.has(name)&&req.headers.get(name)!=='public')return json({message:'Invalid schema',code:'42501'},403);
 let accessToken:string|undefined;
 if(route.kind!=='read'||route.name!=='departments'){
  if(!identifier)return json({message:'Sign in required'},401);
  // Pending head/admin sessions can only query their own small role projection.
  // Never forward arbitrary data or RPC requests before AAL2.
  const current=await service.current(identifier,scope);
  if(!current)return json({message:'Sign in required'},401);
  if(current.ready)accessToken=(await service.authorize(identifier,scope)).accessToken;
  else{
   if(!pendingReadAllowed(route,url,current))return json({message:'Authenticator verification required'},403);
   accessToken=(await service.authorizeMfa(identifier,scope)).accessToken;
  }
 }
 const headers=new Headers();
 for(const name of ['Accept','Content-Type','Prefer','Range','Range-Unit','Accept-Profile','Content-Profile']){const v=req.headers.get(name);if(v)headers.set(name,v);}
 if(route.kind==='upload')headers.set('x-upsert','false');
 let body:Uint8Array<ArrayBuffer>|undefined;
 if(!['GET','HEAD'].includes(req.method)){
  const bytes=await bounded(req,route.max);if(!bytes)return json({message:'Request too large or invalid'},413);body=bytes;
  if(route.kind==='sign'){
   try{
    const b=JSON.parse(new TextDecoder().decode(body));
    if(!Number.isInteger(b.expiresIn)||b.expiresIn<1||b.expiresIn>300||Object.keys(b).some(k=>k!=='expiresIn'&&k!=='paths'))throw Error();
    if(path.split('/').length===6&&(!Array.isArray(b.paths)||b.paths.length<1||b.paths.length>100||b.paths.some((p:unknown)=>typeof p!=='string'||!safeObject(p))))throw Error();
   }catch{return json({message:'Invalid evidence signing request'},400);}
  }
  if(route.kind==='write'){
   try{
    const b=JSON.parse(new TextDecoder().decode(body));
    if(!b||typeof b!=='object'||Array.isArray(b))throw Error();
    const allowed=route.name==='staff_notifications'?['is_read']:route.name==='officer_activity_heartbeats'?['officer_id','department_id','last_active_at','active_view']:['staff_role','updated_at'];
    if(Object.keys(b).some(k=>!allowed.includes(k)))throw Error();
    if(route.name==='staff_notifications'&&(b.is_read!==true||!url.searchParams.get('id')?.startsWith('eq.')))throw Error();
    if(route.name==='officer_activity_heartbeats'&&b.department_id!==scope.department)throw Error();
    if(route.name==='department_memberships'&&!url.searchParams.get('id')?.startsWith('eq.'))throw Error();
   }catch{return json({message:'Invalid update'},400);}
  }
 }
 const res=await provider.request(path+url.search,{method:req.method,headers,...(body?{body}:{})},accessToken);
 const out=privateResponseHeaders();out.set('Content-Type','application/json; charset=utf-8');
 for(const k of ['Content-Range','Range-Unit']){const v=res.headers.get(k);if(v)out.set(k,v);}
 if(req.method==='HEAD'||res.status===204)return new Response(null,{status:res.status,headers:out});
 let data:unknown;try{data=await res.json();}catch{return json({message:'Staff service unavailable'},502);}
 if(!res.ok){
  const b=data as {code?:unknown;message?:unknown;error?:unknown};
  const code=typeof b?.code==='string'&&/^[A-Za-z0-9_]{1,80}$/.test(b.code)?b.code:undefined;
  // Keep known safe business-rule error codes; never return provider details,
  // SQL internals, raw account data or credentials from failed upstream calls.
  const message=res.status===429?'Too many requests':res.status===401||res.status===403?'Staff operation not authorized':'Staff operation could not be completed';
  return json({message,error:message,...(code?{code}:{})},res.status);
 }
 if(hasProviderTokens(data))return json({message:'Invalid service response'},502);
 return new Response(JSON.stringify(data),{status:res.status,headers:out});
}
