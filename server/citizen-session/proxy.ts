// Fixed same-origin bridge for the current citizen PostgREST, evidence and intake contracts.
import { clearSessionCookie,isTrustedMutation,privateResponseHeaders,readSessionCookie } from './security';
import type { CitizenSessionService } from './service';

const ROOT='/api/citizen/proxy';
const TABLES=new Set(['complaints','profiles','complaint_citizen_private','departments']);
const OWNER_RPCS=new Set(['v50_citizen_review_status','v42_owner_complaint_progress','v39_citizen_work_status','v39_report_overdue_officer','v14_my_work_proofs','v1318_my_work_proofs','v1318_citizen_feedback','v44_link_tracking_receipt','claim_guest_complaint']);
const PUBLIC_RPCS=new Set(['get_guest_complaint_status','get_guest_complaint_narrative','public_karachi_issue_cells']);
const PUBLIC_FUNCTIONS=new Set(['submit-classified-complaint','guest-approved-evidence','upload-complaint-photo']);
const MAX_BODY=1_250_000;
type Upstream=(path:string,token:string|undefined,init?:RequestInit)=>Promise<Response>;
function json(body:unknown,status:number,clear=false):Response{
 const h=privateResponseHeaders();h.set('Content-Type','application/json; charset=utf-8');
 if(clear)h.set('Set-Cookie',clearSessionCookie());
 return new Response(JSON.stringify(body),{status,headers:h});
}
async function bounded(req:Request,max:number):Promise<Uint8Array<ArrayBuffer>|null>{
 if(!req.body||Number(req.headers.get('content-length')||0)>max)return null;
 const reader=req.body.getReader();const chunks:Uint8Array[]=[];let size=0;
 try{while(true){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>max){await reader.cancel();return null;}chunks.push(r.value);}}finally{reader.releaseLock();}
 const out=new Uint8Array(size);let offset=0;for(const c of chunks){out.set(c,offset);offset+=c.byteLength;}return out;
}
export function citizenProxyRoute(path:string,method:string):{public:boolean;kind:'table'|'rpc'|'function'|'sign'}|null{
 const pieces=path.split('/').filter(Boolean);
 if(!path.startsWith('/')||path.includes('//')||pieces.some(p=>p==='.'||p==='..'||/%|\\/.test(p)))return null;
 if(pieces[0]==='rest'&&pieces[1]==='v1'){
  if(pieces.length===3&&TABLES.has(pieces[2])&&['GET','HEAD'].includes(method))return {public:pieces[2]==='departments',kind:'table'};
  if(pieces.length===4&&pieces[2]==='rpc'&&method==='POST'){
   if(OWNER_RPCS.has(pieces[3]))return {public:false,kind:'rpc'};
   if(PUBLIC_RPCS.has(pieces[3]))return {public:true,kind:'rpc'};
  }
 }
 if(pieces[0]==='functions'&&pieces[1]==='v1'&&pieces.length===3&&method==='POST'&&PUBLIC_FUNCTIONS.has(pieces[2]))return {public:true,kind:'function'};
 if(pieces[0]==='storage'&&pieces[1]==='v1'&&pieces[2]==='object'&&pieces[3]==='sign'&&pieces[4]==='department-work-proof-private'&&pieces.length>=6&&pieces.slice(5).every(p=>/^[A-Za-z0-9_.-]{1,150}$/.test(p))&&method==='POST')return {public:false,kind:'sign'};
 return null;
}
export function createCitizenProxyHandler(service:CitizenSessionService,upstream:Upstream,origin:string){
 return async(request:Request):Promise<Response>=>{
  const url=new URL(request.url);const method=request.method;
  if(url.origin!==origin||request.headers.get('X-Awaaz-CSRF')!=='1'||(method!=='GET'&&method!=='HEAD'&&!isTrustedMutation(request,origin)))return json({message:'Invalid request origin',code:'42501'},403);
  if(!url.pathname.startsWith(ROOT+'/')||url.search.length>8192)return json({message:'Invalid request'},400);
  const path=url.pathname.slice(ROOT.length);
  const route=citizenProxyRoute(path,method);
  if(!route)return json({message:'Citizen operation not permitted',code:'42501'},403);
  for(const profile of ['Accept-Profile','Content-Profile'])if(request.headers.has(profile)&&request.headers.get(profile)!=='public')return json({message:'Invalid schema',code:'42501'},403);
  try{
   const identifier=readSessionCookie(request.headers.get('Cookie'));
   const active=identifier?await service.authenticate(identifier,false):null;
   if(identifier&&!active)return json({message:'Session expired',code:'AUTHENTICATION_REQUIRED'},401,true);
   if(!active&&!route.public)return json({message:'Sign in required',code:'AUTHENTICATION_REQUIRED'},401);
   const headers=new Headers();
   for(const key of ['Accept','Content-Type','Prefer','Range','Range-Unit','Accept-Profile','Content-Profile']){const value=request.headers.get(key);if(value)headers.set(key,value);}
   let body:Uint8Array<ArrayBuffer>|undefined;
   if(method==='POST'){
    if(path==='/functions/v1/submit-classified-complaint'&&request.headers.get('X-Awaaz-Expected-Citizen')!==(active?.citizen.id??'guest'))return json({message:'Session identity changed',code:'AUTHENTICATION_REQUIRED'},401);
    const bytes=await bounded(request,route.kind==='function'?MAX_BODY:8192);
    if(!bytes)return json({message:'Invalid or oversized request',code:'INVALID_COMPLAINT_PAYLOAD'},413);
    body=bytes;
    if(route.kind==='sign'){
     try{const input=JSON.parse(new TextDecoder().decode(bytes));if(!Number.isInteger(input.expiresIn)||input.expiresIn<1||input.expiresIn>300||Object.keys(input).some(k=>k!=='expiresIn'))throw Error();}catch{return json({message:'Invalid evidence expiry'},400);}
    }
   }
   // Never forward browser Authorization, Cookie, API keys or arbitrary headers.
   const response=await upstream(path+url.search,active?.tokens.accessToken,{method,headers,...(body?{body}:{})});
   const output=privateResponseHeaders();output.set('Content-Type','application/json; charset=utf-8');
   for(const key of ['Content-Range','Range-Unit']){const value=response.headers.get(key);if(value)output.set(key,value);}
   if(method==='HEAD'||response.status===204)return new Response(null,{status:response.status,headers:output});
   let data:unknown;try{data=await response.json();}catch{return json({message:'Service unavailable'},502);}
   if(!response.ok){
    const raw=data as {code?:unknown;error?:unknown;message?:unknown};
    const code=typeof raw?.code==='string'&&/^[A-Za-z0-9_]{1,80}$/.test(raw.code)?raw.code:undefined;
    const message=response.status===401?'Authentication required':response.status===429?'Too many requests':'Citizen request could not be completed';
    return json({message,error:message,...(code?{code}:{})},response.status);
   }
   // These endpoints do not return provider credentials. As a defense in depth
   // reject an unexpected top-level token response rather than exposing it.
   if(data&&typeof data==='object'&&!Array.isArray(data)&&('access_token'in data||'refresh_token'in data))return json({message:'Invalid service response'},502);
   return new Response(JSON.stringify(data),{status:response.status,headers:output});
  }catch{return json({message:'Citizen service temporarily unavailable'},503);}
 };
}
