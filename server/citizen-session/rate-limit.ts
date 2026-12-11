import type { SessionDatabase } from './store';

const WINDOW=5*60*1000;
const limits:Record<string,number>={
  '/api/citizen/session/login':8,
  '/api/citizen/email/register':5,
  '/api/citizen/email/recover':5,
  '/api/citizen/email/exchange':10,
  '/api/citizen/email/password':5,
  '/api/citizen/session/activity':20,
  '/api/citizen/session/devices/revoke':20,
  '/api/citizen/session/logout':20,
  '/api/citizen/data/submit':10,
  '/api/citizen/data/claim':8,
  '/api/citizen/data/track':20,
  '/api/citizen/proxy/functions/v1/submit-classified-complaint':10,
  '/api/citizen/proxy/functions/v1/upload-complaint-photo':10,
  '/api/citizen/proxy/functions/v1/guest-approved-evidence':30,
  '/api/citizen/proxy/rest/v1/rpc/v44_link_tracking_receipt':8,
  '/api/citizen/proxy/rest/v1/rpc/claim_guest_complaint':8,
  '/api/citizen/proxy/rest/v1/rpc/v1318_citizen_feedback':20,
  '/api/citizen/proxy/rest/v1/rpc/v39_report_overdue_officer':10,
};

export async function allowCitizenRequest(db:SessionDatabase,request:Request,secret:string,now=Date.now()):Promise<boolean> {
  const path=new URL(request.url).pathname;
  const limit=limits[path];
  if(request.method!=='POST'||!limit)return true;
  // Trust only Cloudflare's edge-injected client IP, not X-Forwarded-For.
  const ip=request.headers.get('CF-Connecting-IP');
  if(!ip||ip.length>64||!(/^[0-9a-fA-F:.]+$/.test(ip)))return false;
  const encoder=new TextEncoder();
  const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const windowStart=Math.floor(now/WINDOW)*WINDOW;
  const digest=new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode('citizen-rate-v1:'+path+':'+windowStart+':'+ip)));
  const bucket=Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('');
  const result=await db.prepare(
    'INSERT INTO citizen_rate_limits(bucket,hits,expires_at) VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 WHERE hits<? RETURNING hits'
  ).bind(bucket,windowStart+WINDOW,limit).first<{hits:number}>();
  // Small bounded housekeeping batches; never log the IP or user credentials.
  if(result?.hits===1)await db.prepare('DELETE FROM citizen_rate_limits WHERE bucket IN (SELECT bucket FROM citizen_rate_limits WHERE expires_at<=? LIMIT 100)').bind(now).run();
  if(!result)return false;
  // Coarse authentication-wide ceiling adds a second boundary beyond per-IP limits.
  // Keep ordinary authenticated operations separate from this shared quota.
  if(['/api/citizen/session/login','/api/citizen/email/register','/api/citizen/email/recover','/api/citizen/email/exchange','/api/citizen/email/password'].includes(path)){
    const global=await db.prepare('INSERT INTO citizen_rate_limits(bucket,hits,expires_at) VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 WHERE hits<? RETURNING hits').bind('auth-global:'+windowStart,windowStart+WINDOW,300).first<{hits:number}>();
    if(!global)return false;
  }
  return true;
}
