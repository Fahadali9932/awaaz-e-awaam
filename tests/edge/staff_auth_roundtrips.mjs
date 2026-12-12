import assert from 'node:assert/strict';
import test from 'node:test';
let handler,requests,state;
globalThis.Deno={serve(fn){handler=fn},env:{get(key){return {SUPABASE_URL:'https://fixture.invalid',SUPABASE_SERVICE_ROLE_KEY:'fixture-service',SUPABASE_ANON_KEY:'fixture-anon'}[key]}}};
await import('../../supabase/functions/staff-credential-exchange/index.ts');
function setup(overrides={}){
 requests=[];state={prepared:{allowed:true,email:'head@example.invalid',user_id:'fixture-head'},quota:true,authStatus:200,userId:'fixture-head',...overrides};
 globalThis.fetch=async(url,init)=>{
  const path=new URL(url).pathname,body=JSON.parse(init.body);
  requests.push({path,body});
  if(path.endsWith('/v59_staff_exchange_prepare'))return Response.json(state.prepared,{status:state.prepareStatus??200});
  if(path.endsWith('/v56_edge_request_quota'))return Response.json(state.quota);
  if(path.endsWith('/token'))return Response.json({user:{id:state.userId},access_token:'fixture-access',refresh_token:'fixture-refresh'},{status:state.authStatus});
  throw Error('Unexpected outbound request');
 };
}
const valid={identifier:' HEAD-1 ',department:' KMC ',password:'fixture-password',captchaToken:'fixture-provider-proof'};
const send=(data=valid)=>handler(new Request('https://fixture.invalid/login',{method:'POST',body:typeof data==='string'?data:JSON.stringify(data)}));
test('two upstream requests, quotas first, same provider CAPTCHA and response',async()=>{
 setup();const r=await send();assert.equal(r.status,200);
 assert.deepEqual(await r.json(),{access_token:'fixture-access',refresh_token:'fixture-refresh'});
 assert.deepEqual(requests.map(x=>x.path),['/rest/v1/rpc/v59_staff_exchange_prepare','/auth/v1/token']);
 assert.equal(requests[0].body.p_identifier,'head-1');assert.equal(requests[0].body.p_department,'kmc');
 assert.match(requests[0].body.p_client_hash,/^[a-f0-9]{64}$/);assert.match(requests[0].body.p_key_hash,/^[a-f0-9]{64}$/);
 assert.equal('password' in requests[0].body,false);
 assert.deepEqual(requests[1].body.gotrue_meta_security,{captcha_token:'fixture-provider-proof'});
});
test('denied or unavailable quota never calls password provider',async()=>{
 for(const [prepared,status] of [[{allowed:false},429],[{allowed:false,unavailable:true},503]]){
  setup({prepared});assert.equal((await send()).status,status);assert.equal(requests.length,1);
 }
 setup({prepareStatus:500});assert.equal((await send()).status,503);assert.equal(requests.length,1);
});
test('malformed, oversized and invalid requests still consume network quota',async()=>{
 for(const [data,status] of [['{',400],['x'.repeat(8193),400],[{...valid,password:''},401]]){
  setup();assert.equal((await send(data)).status,status);assert.equal(requests.length,1);assert.match(requests[0].path,/v56_edge_request_quota$/);
  setup({quota:false});assert.equal((await send(data)).status,429);assert.equal(requests.length,1);
 }
});
test('unknown or mismatched account never receives tokens',async()=>{
 setup({prepared:{allowed:true}});assert.equal((await send()).status,401);assert.match(requests[1].body.email,/^missing-[a-f0-9]{32}@example.invalid$/);
 setup({userId:'wrong'});assert.equal((await send()).status,401);
 setup({authStatus:429});assert.equal((await send()).status,429);
 setup({authStatus:400});assert.equal((await send()).status,401);
});
