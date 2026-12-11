import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyHeaders,verifyProduction,ORIGIN,EDGE,retired,citizenAnonymousChecks,staffAnonymousChecks } from './production-security-monitor.mjs';
const headers=()=>new Headers({'Content-Security-Policy':"default-src 'self'; script-src 'self' 'sha256-abc'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",'Strict-Transport-Security':'max-age=31536000','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Permissions-Policy':'camera=(self)','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex'});
test('accepts production-style restrictive headers',()=>assert.doesNotThrow(()=>verifyHeaders(headers(),{sensitive:true})));
test('rejects public caching on private routes',()=>{const h=headers();h.set('Cache-Control','public,max-age=600');assert.throws(()=>verifyHeaders(h,{sensitive:true}),/cached/);});
test('rejects insecure script rules',()=>{const h=headers();h.set('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'");assert.throws(()=>verifyHeaders(h),/script/);});
test('only sends read-only requests to the approved origins',async()=>{let count=0;await verifyProduction(async(url,opts)=>{count++;assert.ok(url.startsWith(ORIGIN+'/')||url.startsWith(EDGE+'/'));assert.ok(['GET','HEAD'].includes(opts.method));const denied=[...citizenAnonymousChecks,...staffAnonymousChecks].find(([p])=>url===ORIGIN+p);if(denied)return new Response(null,{status:denied[1],headers:headers()});if(retired.some(n=>url===EDGE+'/'+n))return new Response(null,{status:401});if(url.includes('?health=1'))return Response.json({status:'ready'});return new Response(null,{headers:headers()});});assert.equal(count,8+citizenAnonymousChecks.length+staffAnonymousChecks.length+retired.length+1);});
test('detects a diagnostic which still returns public success',async()=>{await assert.rejects(()=>verifyProduction(async(url)=>new Response(null,{headers:headers(),status:[...citizenAnonymousChecks,...staffAnonymousChecks].find(([p])=>url===ORIGIN+p)?.[1]??200})),/Diagnostic still publicly accessible/);});

test('allows the exact Turnstile script origin but not arbitrary HTTPS script sources',()=>{
 const h=headers();h.set('Content-Security-Policy',"default-src 'self'; script-src 'self' 'sha256-abc' https://challenges.cloudflare.com; frame-ancestors 'none'; object-src 'none'; base-uri 'none'");
 assert.doesNotThrow(()=>verifyHeaders(h));
 h.set('Content-Security-Policy',"default-src 'self'; script-src 'self' https://example.invalid; frame-ancestors 'none'; object-src 'none'; base-uri 'none'");
 assert.throws(()=>verifyHeaders(h),/script/);
});
