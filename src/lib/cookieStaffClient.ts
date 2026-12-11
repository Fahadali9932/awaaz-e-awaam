import { createClient,type SupabaseClient } from '@supabase/supabase-js';
import { staffSessionApi,staffRequestHeaders,initialStaffCookieRole,subscribeStaffSession,clearLegacyStaffTokens,type StaffCookieView } from './staffSessionApi';
function safeUser(s:StaffCookieView|null){return s?{id:s.id,email:s.email,user_metadata:{full_name:s.fullName??'',username:s.username??''},app_metadata:{},aud:'authenticated'}:null;}
function safeSession(s:StaffCookieView|null){const user=safeUser(s);return user?{user}:null;}
const failure=(e:unknown)=>e instanceof Error?e:new Error('Staff authentication unavailable.');
export function createCookieStaffClient(url:string,fetcher:typeof fetch=fetch):SupabaseClient{
 clearLegacyStaffTokens();
 const origin=new URL(url).origin;
 const bridge:typeof fetch=async(input,init)=>{
  const req=new Request(input,init),target=new URL(req.url);
  if(target.origin!==origin||!/^\/(rest|storage|functions)\/v1\//.test(target.pathname))throw Error('Unexpected staff data destination');
  if(!initialStaffCookieRole&&!(target.pathname==='/rest/v1/departments'&&['GET','HEAD'].includes(req.method)))throw Error('Choose your assigned staff portal.');
  const body=['GET','HEAD'].includes(req.method)?undefined:await req.arrayBuffer();
  return fetcher(window.location.origin+staffSessionApi.proxyPath(target.pathname)+target.search,{method:req.method,headers:staffRequestHeaders(new Headers(req.headers)),body,signal:req.signal,credentials:'same-origin',cache:'no-store',redirect:'error'});
 };
 const client=createClient(url,'staff-gateway-transport-only',{accessToken:async()=>null,global:{fetch:bridge}});
 const auth={
  async getUser(){try{return {data:{user:safeUser(await staffSessionApi.current())},error:null};}catch(e){return {data:{user:null},error:failure(e)};}},
  async getSession(){try{return {data:{session:safeSession(await staffSessionApi.current())},error:null};}catch(e){return {data:{session:null},error:failure(e)};}},
  onAuthStateChange(callback:(event:string,session:ReturnType<typeof safeSession>)=>void){
   let live=true,sequence=0;const update=async(event:string)=>{const run=++sequence;try{const s=await staffSessionApi.current();if(live&&run===sequence)callback(s?event:'SIGNED_OUT',safeSession(s));}catch{/* an outage never establishes access */}};
   const off=subscribeStaffSession(event=>{if(event==='SIGNED_OUT'){++sequence;if(live)callback(event,null);}else void update(event);});void update('INITIAL_SESSION');return {data:{subscription:{unsubscribe:()=>{live=false;off();}}}};
  },
  async signOut(){try{await staffSessionApi.logout();return {error:null};}catch(e){return {error:failure(e)};}},
  async signInWithPassword(input:{email:string;password:string;options?:{captchaToken?:string}}){
   try{if(initialStaffCookieRole!=='admin')throw Error('Choose the assigned department and staff role.');const s=await staffSessionApi.login(input.email,input.password,null,input.options?.captchaToken);return {data:{user:safeUser(s),session:safeSession(s)},error:null};}catch(e){return {data:{user:null,session:null},error:failure(e)};}
  },
  async setSession(){return {data:{user:null,session:null},error:new Error('Direct provider token import is not allowed.')};},
  async signUp(){return {data:{user:null,session:null},error:new Error('Staff credentials are issued by authorized administrators.')};},
  async updateUser(input:{password?:string}){
   try{if(typeof input.password!=='string'||Object.keys(input).some(k=>k!=='password'))throw Error('Unsupported staff account update');await staffSessionApi.password(input.password);return {data:{user:safeUser(await staffSessionApi.current())},error:null};}catch(e){return {data:{user:null},error:failure(e)};}
  },
  mfa:{
   async listFactors(){try{return {data:await staffSessionApi.factors(),error:null};}catch(e){return {data:null,error:failure(e)};}},
   async enroll(){try{return {data:await staffSessionApi.enroll(),error:null};}catch(e){return {data:null,error:failure(e)};}},
   async challenge({factorId}:{factorId:string}){try{return {data:await staffSessionApi.challenge(factorId),error:null};}catch(e){return {data:null,error:failure(e)};}},
   async verify({factorId,challengeId,code}:{factorId:string;challengeId:string;code:string}){try{return {data:safeSession(await staffSessionApi.verify(factorId,challengeId,code)),error:null};}catch(e){return {data:null,error:failure(e)};}},
   async challengeAndVerify({factorId,code}:{factorId:string;code:string}){try{const c=await staffSessionApi.challenge(factorId);return {data:safeSession(await staffSessionApi.verify(factorId,c.id,code)),error:null};}catch(e){return {data:null,error:failure(e)};}},
   async getAuthenticatorAssuranceLevel(){
    try{const s=await staffSessionApi.current();if(!s)throw Error('Sign in required.');const factors=s.role==='officer'?[]:(await staffSessionApi.factors()).totp;return {data:{currentLevel:s.aal,nextLevel:factors.length?'aal2':s.aal,currentAuthenticationMethods:[]},error:null};}catch(e){return {data:null,error:failure(e)};}
   }
  }
 };
 Object.defineProperty(client,'auth',{value:auth,writable:false,configurable:false});
 return client;
}
