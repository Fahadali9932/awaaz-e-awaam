// Read-only security smoke checks. Never submit complaints, authenticate real people,
// print response bodies, or read private records. No secrets are needed.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
export const ORIGIN='https://awaaz-e-awam.pages.dev';
export const EDGE='https://jvbulmmdwovtgaxojxhn.supabase.co/functions/v1';
export const citizenAnonymousChecks=[['/api/citizen/session',401],['/api/citizen/session/devices',401],['/api/citizen/session/security-events',401],['/api/citizen/proxy/rest/v1/complaints',403],['/api/citizen/proxy/rest/v1/profiles',403]];
export const staffAnonymousChecks=['head','officer','admin'].flatMap(role=>[['/api/staff/'+role+'/session',401],['/api/staff/'+role+'/proxy/rest/v1/complaints?select=id',401]]);
export const retired=['run009-repaired-runtime-check','run009-runtime-check','final20k-runtime-selftest','v6-fixed-runtime-check','evaluate-run006-candidate','evaluate-run006-repository','temporary-classifier-preview-dec05'];
export function verifyHeaders(headers,{sensitive=false}={}){
 const csp=headers.get('content-security-policy')||'';
 assert.match(csp,/(?:^|;)\s*default-src\s+'self'(?=\s|;|$)/i,'Missing restrictive default CSP');
 assert.match(csp,/(?:^|;)\s*frame-ancestors\s+'none'(?=\s|;|$)/i,'Missing frame-ancestors policy');
 assert.match(csp,/(?:^|;)\s*object-src\s+'none'(?=\s|;|$)/i,'Missing object-src policy');
 assert.match(csp,/(?:^|;)\s*base-uri\s+'none'(?=\s|;|$)/i,'Missing base-uri policy');
 const scripts=csp.split(';').find(d=>/^\s*script-src\s/i.test(d))||'';
 const scriptSources=scripts.trim().split(/\s+/).slice(1);
 assert.ok(scriptSources.length>0&&scriptSources.every(source=>source==="'self'"||/^'sha256-[A-Za-z0-9+/=]+'$/.test(source)||source==='https://challenges.cloudflare.com'),'Unexpected broad script permission');
 assert.match(headers.get('strict-transport-security')||'',/max-age\s*=\s*[1-9]\d{6,}/i,'HSTS missing or too short');
 assert.equal(headers.get('x-content-type-options')?.toLowerCase(),'nosniff');
 assert.equal(headers.get('x-frame-options')?.toUpperCase(),'DENY');
 assert.ok(headers.get('permissions-policy'),'Permissions policy missing');
 if(sensitive){
  assert.match(headers.get('cache-control')||'',/(?:^|,)\s*no-store\s*(?:,|$)/i,'Sensitive route may be cached');
  assert.equal(headers.get('referrer-policy')?.trim().toLowerCase(),'no-referrer','Sensitive route may disclose URL via referrer');
  assert.match(headers.get('x-robots-tag')||'',/noindex/i,'Sensitive route is indexable');
 }
}
export async function verifyProduction(fetcher=fetch){
 const safeFetch=(url,method='GET',headers)=>fetcher(url,{method,headers,redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(15000)});
 for(const path of ['/', '/department/head','/department/officer','/admin','/dashboard','/track','/login','/reset-password']){
  const res=await safeFetch(ORIGIN+path);
  assert.equal(res.status,200,'Unexpected page status: '+path);
  verifyHeaders(res.headers,{sensitive:path!=='/'});
  await res.body?.cancel();
  console.log('PASS headers: '+path);
 }
 for(const [path,expected] of citizenAnonymousChecks){
  const res=await safeFetch(ORIGIN+path);
  assert.equal(res.status,expected,'Anonymous citizen boundary failed: '+path);
  assert.match(res.headers.get('cache-control')||'',/no-store/i,'Session response may be cached');
  await res.body?.cancel();
  console.log('PASS anonymous citizen boundary: '+path);
 }
 for(const [path,expected] of staffAnonymousChecks){
  const res=await safeFetch(ORIGIN+path,'GET',{'X-Awaaz-CSRF':'1','X-Awaaz-Tab':'a'.repeat(32),'X-Awaaz-Department':'kmc'});
  assert.equal(res.status,expected,'Anonymous staff boundary failed: '+path);
  assert.match(res.headers.get('cache-control')||'',/no-store/i,'Staff session response may be cached');
  await res.body?.cancel();
  console.log('PASS anonymous staff boundary: '+path);
 }
 for(const name of retired){
  const res=await safeFetch(EDGE+'/'+name,'HEAD');
  assert.ok([401,403,404,410].includes(res.status),'Diagnostic still publicly accessible: '+name+' ('+res.status+')');
  await res.body?.cancel();
  console.log('PASS retired diagnostic: '+name);
 }
 const health=await safeFetch(EDGE+'/submit-classified-complaint?health=1');
 assert.equal(health.status,200,'Active intake health check failed');
 const state=await health.json();
 assert.equal(state.status,'ready','Intake is not ready');
 console.log('PASS active intake health');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 verifyProduction().catch(e=>{console.error('Security check failed: '+(e instanceof Error?e.message:'Unknown failure'));process.exitCode=1;});
}
