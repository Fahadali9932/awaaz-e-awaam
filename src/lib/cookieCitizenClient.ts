// The Supabase SDK handles only query/response encoding in cookie mode.
 // No real Supabase access or refresh token is returned to or stored by this client.
import { createClient,type SupabaseClient } from '@supabase/supabase-js';
import { citizenSessionApi,subscribeCitizenSession,type CookieCitizen } from './citizenSessionApi';
function userView(citizen:CookieCitizen|null){
 return citizen?{id:citizen.id,email:citizen.email,user_metadata:{phone:citizen.phone??''},app_metadata:{},aud:'authenticated'}:null;
}
const toError=(e:unknown)=>e instanceof Error?e:new Error('Secure session unavailable');
export function createCookieCitizenClient(url:string,key:string,fetcher:typeof fetch=fetch):SupabaseClient{
 const origin=new URL(url).origin;
 const bridge:typeof fetch=async(input,init)=>{
  const req=new Request(input,init);const target=new URL(req.url);
  if(target.origin!==origin||!/^\/(rest|storage|functions)\/v1\//.test(target.pathname))throw new Error('Unexpected citizen data destination');
  const headers=new Headers(req.headers);headers.delete('Authorization');headers.delete('apikey');headers.delete('Cookie');headers.set('X-Awaaz-CSRF','1');
  const destination=window.location.origin+'/api/citizen/proxy'+target.pathname+target.search;
  // Clone rather than reuse a consumed stream; the SDK's multipart boundary is preserved.
  const body=['GET','HEAD'].includes(req.method)?undefined:await req.arrayBuffer();
  return fetcher(destination,{method:req.method,headers,body,signal:req.signal,credentials:'same-origin',cache:'no-store',redirect:'error'});
 };
 const client=createClient(url,key,{accessToken:async()=>null,global:{fetch:bridge}});
 // SDK accessToken mode disables its internal browser auth client. This minimal
 // metadata-only facade is the only auth surface used by the current citizen UI.
 const auth={
  async getUser(){try{return {data:{user:userView(await citizenSessionApi.current())},error:null};}catch(e){return {data:{user:null},error:toError(e)};}},
  async getSession(){try{const user=userView(await citizenSessionApi.current());return {data:{session:user?{user}:null},error:null};}catch(e){return {data:{session:null},error:toError(e)};}},
  onAuthStateChange(callback:(event:string,session:{user:NonNullable<ReturnType<typeof userView>>}|null)=>void){
   let live=true,sequence=0,last:string|null|undefined;
   const check=async(initial=false)=>{const run=++sequence;try{const user=userView(await citizenSessionApi.current());if(!live||run!==sequence)return;const id=user?.id??null;if(initial||id!==last){last=id;callback(initial?'INITIAL_SESSION':user?'SIGNED_IN':'SIGNED_OUT',user?{user}:null);}}catch{/* do not treat an outage as a sign-out */}};
   const unsubscribe=subscribeCitizenSession(()=>void check());void check(true);
   return {data:{subscription:{unsubscribe:()=>{live=false;unsubscribe();}}}};
  },
  async signOut(){try{await citizenSessionApi.logout();return {error:null};}catch(e){return {error:toError(e)};}},
 };
 Object.defineProperty(client,'auth',{value:auth,writable:false,configurable:false});
 return client;
}
