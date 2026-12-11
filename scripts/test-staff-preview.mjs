import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const ORIGIN='https://fix-v58c-staff-cookie-foundation.awaaz-e-awam.pages.dev';
const headers={'X-Awaaz-CSRF':'1','X-Awaaz-Tab':'a'.repeat(32),'X-Awaaz-Department':'kmc'};
const deadline=Date.now()+180000;
let status=0;
while(Date.now()<deadline){
 try{const r=await fetch(ORIGIN+'/api/staff/head/session',{headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)});status=r.status;await r.body?.cancel();if(status===401)break;}catch{/* deployment not ready */}
 await new Promise(resolve=>setTimeout(resolve,5000));
}
assert.equal(status,401,'Staff preview gateway not ready');
for(const role of ['head','officer','admin']){
 const r=await fetch(ORIGIN+'/api/staff/'+role+'/session',{headers,redirect:'error'});
 assert.equal(r.status,401,role+' anonymous session');
 assert.match(r.headers.get('cache-control')||'',/no-store/);
 const denied=await fetch(ORIGIN+'/api/staff/'+role+'/proxy/rest/v1/complaints?select=id',{headers,redirect:'error'});
 assert.equal(denied.status,401,role+' anonymous private data');
}
const csrf=await fetch(ORIGIN+'/api/staff/head/login',{method:'POST',headers:{...headers,Origin:'https://other.invalid','Content-Type':'application/json'},body:'{}',redirect:'error'});
assert.equal(csrf.status,403,'Cross-origin mutation denied');
console.log('PASS staff preview anonymous and CSRF boundaries');
const browser=await chromium.launch({headless:true});
try{
 for(const [role,path,viewport] of [['head','/department/head/login?dept=kmc',{width:1440,height:1000}],['officer','/department/officer/login?dept=kmc',{width:430,height:900}],['admin','/admin/login',{width:1440,height:1000}]]){
  const context=await browser.newContext({viewport,serviceWorkers:'block'});const page=await context.newPage();
  const providerRequests=[];page.on('request',r=>{if(r.url().includes('.supabase.co/auth/v1/')||r.url().includes('.supabase.co/rest/v1/'))providerRequests.push(r.url().split('?')[0]);});
  await page.goto(ORIGIN+path,{waitUntil:'domcontentloaded'});
  await page.locator('input[type=password]').first().waitFor({state:'visible',timeout:20000});
  const values=await page.evaluate(()=>[...Object.keys(localStorage),...Object.keys(sessionStorage)]);
  assert.ok(!values.some(k=>k.startsWith('awaaz-staff-')||/auth-token/.test(k)),role+' legacy token storage present');
  assert.equal(providerRequests.length,0,role+' direct provider request');
  console.log('PASS '+role+' preview login renders without direct provider session storage');
  await context.close();
 }
}finally{await browser.close();}
