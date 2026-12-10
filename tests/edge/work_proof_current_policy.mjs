import assert from 'node:assert/strict';
import test from 'node:test';
import {registerHooks} from 'node:module';
let handler,client,options,uploads,removals,proofCalls;
const orderId='11111111-1111-4111-8111-111111111111',token='22222222-2222-4222-8222-222222222222';
globalThis.Deno={serve(fn){handler=fn},env:{get(key){return {SUPABASE_URL:'https://fixture.invalid',SUPABASE_SERVICE_ROLE_KEY:'fixture-admin',SUPABASE_ANON_KEY:'fixture-anon'}[key]}}};
globalThis.createProofClient=()=>client;
registerHooks({resolve(specifier,context,next){if(!specifier.startsWith('jsr:'))return next(specifier,context);return {url:'data:text/javascript,'+encodeURIComponent(specifier.includes('supabase-js')?'export const createClient=globalThis.createProofClient;':''),shortCircuit:true};}});
await import('../../supabase/functions/upload-department-work-proof/index.ts');
function setup(overrides={}){
 options={lat:28.43,lon:70.30,accuracy:141,allowed:true,owner:'officer-1',consumed:false,expired:false,failSave:false,...overrides};
 uploads=[];removals=[];proofCalls=[];
 client={auth:{getUser:async()=>({data:{user:{id:'officer-1'}},error:null})},from(table){const q={select(){return q},eq(){return q},async maybeSingle(){return {error:null,data:table==='department_work_orders'?{id:orderId,department_id:'kelectric',officer_id:options.owner,status:'in_progress'}:{latitude:options.lat,longitude:options.lon,accuracy:options.accuracy,expires_at:new Date(Date.now()+(options.expired?-60000:60000)).toISOString(),consumed_at:options.consumed?new Date().toISOString():null}}}};return q},storage:{from(){return {async upload(path){uploads.push(path);return {error:null}},async remove(paths){removals.push(...paths);return {error:null}}}}},async rpc(name,args){if(name==='v16_staff_operational_access')return {data:options.allowed,error:null};proofCalls.push({name,args});return options.failSave?{data:null,error:{message:'fixture failure'}}:{data:{success:true,submitted:true,gpsVerified:false},error:null}}};
}
function send(overrides={}){
 const v={latitude:options.lat,longitude:options.lon,accuracy:options.accuracy,...overrides};const form=new FormData();
 form.append('orderId',orderId);form.append('verificationId',token);
 for(const [k,value] of Object.entries(v))if(value!==null)form.append(k,String(value));
 form.append('photo',new Blob([new Uint8Array([255,216,255,224,0,16,74,70,73,70])],{type:'image/jpeg'}),'camera.jpg');
 return handler(new Request('https://fixture.invalid/proof',{method:'POST',headers:{Authorization:'Bearer fixture'},body:form}));
}
test('accepts external test location with low accuracy and matching fresh token for HOD review',async()=>{setup();const r=await send();assert.equal(r.status,201);assert.equal((await r.json()).gpsVerified,false);assert.equal(uploads.length,1);assert.equal(proofCalls[0].name,'v23_record_verified_proof');assert.equal(proofCalls[0].args.p_verification,token)});
test('accepts authorized Sindh proof as before',async()=>{setup({lat:24.86,lon:67.01,accuracy:12});assert.equal((await send()).status,201);assert.equal(uploads.length,1)});
test('invalid and missing coordinates rejected before storage',async()=>{setup();assert.equal((await send({latitude:91})).status,400);assert.equal((await send({latitude:null})).status,400);assert.equal(uploads.length,0)});
test('rejects cross-officer or inactive access',async()=>{setup({owner:'different-officer'});assert.equal((await send()).status,403);assert.equal(uploads.length,0);setup({allowed:false});assert.equal((await send()).status,403);assert.equal(uploads.length,0)});
test('rejects mismatched, expired and consumed token before uploading',async()=>{setup();let r=await send({latitude:28.44});assert.equal(r.status,409);assert.equal((await r.json()).code,'LOCATION_TOKEN_INVALID');assert.equal(uploads.length,0);setup({expired:true});assert.equal((await send()).status,409);setup({consumed:true});assert.equal((await send()).status,409);assert.equal(uploads.length,0)});
test('failed database save cleans stored evidence',async()=>{setup({failSave:true});const r=await send();assert.equal(r.status,409);assert.equal((await r.json()).code,'PROOF_SAVE_FAILED');assert.deepEqual(removals,uploads)});
