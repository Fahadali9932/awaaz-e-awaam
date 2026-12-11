import { attachBotProof,type BotProof } from './botProof';
import { createAuthInFlightRead } from './authInFlight';
// Browser metadata only; opaque bearer cookie is HttpOnly and managed by the server.
export const staffCookieSessionsEnabled=import.meta.env.VITE_STAFF_COOKIE_SESSIONS==='true';
export type StaffCookieRole='head'|'officer'|'admin';
export type StaffCookieView={id:string;email:string;role:StaffCookieRole;department:string|null;aal:'aal1'|'aal2';ready:boolean;fullName?:string;username?:string;mustChangePassword?:boolean};
const roles=new Set(['head','officer','admin']);
const departments=new Set(['kmc','kwsc','kelectric','ssgc','sswmb','sbca']);
function initialRole():StaffCookieRole|null{
 if(typeof window==='undefined')return null;
 if(/^\/admin(?:\/|$)/.test(window.location.pathname))return 'admin';
 const m=window.location.pathname.match(/^\/department\/(head|officer)(?:\/|$)/);
 return m?m[1] as StaffCookieRole:null;
}
export const initialStaffCookieRole=initialRole();
const scopeKey='awaaz_staff_cookie_department_'+(initialStaffCookieRole??'public');
const tabKey='awaaz_staff_cookie_tab_'+(initialStaffCookieRole??'public');
const get=(key:string)=>{try{return sessionStorage.getItem(key);}catch{return null;}};
const set=(key:string,value:string|null)=>{try{if(value===null)sessionStorage.removeItem(key);else sessionStorage.setItem(key,value);}catch{/* storage is only a UI hint */}};
let department=initialStaffCookieRole==='admin'?null:get(scopeKey);
if(department&&!departments.has(department))department=null;
let tab:string|null=null;
function tabId(){if(!tab){const saved=get(tabKey);tab=saved&&/^[a-f0-9]{32}$/.test(saved)?saved:Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');set(tabKey,tab);}return tab;}
export function clearLegacyStaffTokens(){
 if(!staffCookieSessionsEnabled||typeof window==='undefined')return;
 try{for(const storage of [sessionStorage,localStorage]){for(const key of Object.keys(storage))if(/^awaaz-staff-(head|officer|department|admin)-/.test(key)||/^awaaz_staff_auth_tab_/.test(key))storage.removeItem(key);}}catch{/* no JS-readable auth session is initialized in cookie mode */}
}
export class StaffApiError extends Error{
 constructor(message:string,public status:number){super(message);this.name='StaffApiError';}
}
const listeners=new Set<(event:string)=>void>();
const emit=(event:string)=>listeners.forEach(fn=>fn(event));
export function subscribeStaffSession(fn:(event:string)=>void){listeners.add(fn);return()=>{listeners.delete(fn);};}
function view(value:unknown,expectedDepartment:string|null):StaffCookieView{
 if(!value||typeof value!=='object')throw new StaffApiError('Staff session could not be verified.',503);
 const s=value as StaffCookieView;
 if(typeof s.id!=='string'||typeof s.email!=='string'||!roles.has(s.role)||s.role!==initialStaffCookieRole||s.department!==expectedDepartment||!['aal1','aal2'].includes(s.aal)||typeof s.ready!=='boolean'||s.ready!==(s.role==='officer'||s.aal==='aal2'))throw new StaffApiError('Staff session could not be verified.',503);
 return {id:s.id,email:s.email,role:s.role,department:s.department,aal:s.aal,ready:s.ready,fullName:typeof s.fullName==='string'?s.fullName:undefined,username:typeof s.username==='string'?s.username:undefined,mustChangePassword:s.mustChangePassword===true};
}
export function staffRequestHeaders(headers:Headers,selected=department){
 headers.delete('Authorization');headers.delete('apikey');headers.delete('Cookie');headers.set('X-Awaaz-CSRF','1');headers.set('X-Awaaz-Tab',tabId());
 if(selected)headers.set('X-Awaaz-Department',selected);else headers.delete('X-Awaaz-Department');return headers;
}
function endpoint(path:string,role=initialStaffCookieRole){if(!role)throw new StaffApiError('Choose your assigned staff portal.',403);return '/api/staff/'+role+'/'+path;}
async function request<T>(path:string,method:'GET'|'POST'='GET',body?:unknown,selected=department,botToken?:BotProof):Promise<T>{
 const headers=staffRequestHeaders(new Headers({'Content-Type':'application/json'}),selected);
 attachBotProof(headers,botToken);
 let response:Response;try{response=await fetch(endpoint(path),{method,headers,credentials:'same-origin',cache:'no-store',redirect:'error',...(method==='POST'?{body:JSON.stringify(body??{})}:{})});}catch{throw new StaffApiError('Staff authentication service unavailable.',503);}
 let data;try{data=await response.json();}catch{throw new StaffApiError('Staff authentication service unavailable.',503);}
 if(!response.ok)throw new StaffApiError(typeof data.error==='string'?data.error:'Staff authentication failed.',response.status);
 return data as T;
}
const currentRead=createAuthInFlightRead(async (selected:string|null):Promise<StaffCookieView|null>=>{
 try{return view((await request<{session:unknown}>('session','GET',undefined,selected)).session,selected);}catch(e){if(e instanceof StaffApiError&&e.status===401)return null;throw e;}
});
export const staffSessionApi={
 async current():Promise<StaffCookieView|null>{
  if(!initialStaffCookieRole||initialStaffCookieRole!=='admin'&&!department)return null;
  const selected=department;
  const result=await currentRead.get(selected);
  if(selected!==department)return staffSessionApi.current();
  return result;
 },
 async login(identifier:string,password:string,selected:string|null,botToken?:BotProof){
  if(!initialStaffCookieRole||initialStaffCookieRole==='admin'&&selected!==null||initialStaffCookieRole!=='admin'&&(!selected||!departments.has(selected)))throw new StaffApiError('Choose your assigned staff portal and department.',400);
  currentRead.invalidate();
  const result=view((await request<{session:unknown}>('login','POST',{identifier,password},selected,botToken)).session,selected);
  department=selected;set(scopeKey,selected);currentRead.invalidate();emit('SIGNED_IN');return result;
 },
 async logout(){
  if(!initialStaffCookieRole||initialStaffCookieRole!=='admin'&&!department)return;
  currentRead.invalidate();
  try{await request('logout','POST');}catch(e){if(!(e instanceof StaffApiError&&e.status===401))throw e;}finally{department=null;set(scopeKey,null);currentRead.invalidate();emit('SIGNED_OUT');}
 },
 factors:()=>request<{all:unknown[];totp:Array<{id:string;status:string;friendly_name?:string}>;phone:unknown[];webauthn:unknown[]}>('factors'),
 enroll:()=>request<{id:string;type:string;totp:{qr_code:string;secret:string;uri:string}}>('enroll','POST'),
 challenge:(factorId:string)=>request<{id:string;expires_at?:number}>('challenge','POST',{factorId}),
 async verify(factorId:string,challengeId:string,code:string){currentRead.invalidate();const result=view((await request<{session:unknown}>('verify','POST',{factorId,challengeId,code})).session,department);currentRead.invalidate();emit('TOKEN_REFRESHED');return result;},
 async password(password:string){currentRead.invalidate();await request('password','POST',{password});currentRead.invalidate();emit('USER_UPDATED');},
 proxyPath(path:string){return endpoint('proxy'+path,initialStaffCookieRole??'admin');},
};
