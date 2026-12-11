import type { SessionDatabase } from '../citizen-session/store';
export async function allowStaffRequest(db:SessionDatabase,req:Request,secret:string,action:string,now=Date.now()){
 const limits:Record<string,number>={login:6,enroll:3,challenge:12,verify:8,password:4};
 const limit=limits[action];if(!limit)return true;
 const ip=req.headers.get('CF-Connecting-IP');if(!ip||ip.length>64||!/^[a-f0-9:.]+$/i.test(ip))return false;
 const start=Math.floor(now/300000)*300000;
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const bytes=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode('staff-rate:'+start+':'+action+':'+ip));
 const hash=Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
 const sql='INSERT INTO staff_rate_limits(bucket,hits,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 WHERE hits<? RETURNING hits';
 const local=await db.prepare(sql).bind(hash,start+300000,limit).first<{hits:number}>();
 if(!local)return false;
 if(local.hits===1)await db.prepare('DELETE FROM staff_rate_limits WHERE bucket IN (SELECT bucket FROM staff_rate_limits WHERE expires_at<=? LIMIT 100)').bind(now).run();
 const global=await db.prepare(sql).bind('global:'+action+':'+start,start+300000,action==='login'?180:300).first<{hits:number}>();
 return Boolean(global);
}
