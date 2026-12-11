// Staging staff credential exchange. No account identifiers are returned before authentication.
const headers = {"Content-Type":"application/json","Cache-Control":"no-store","Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","X-Content-Type-Options":"nosniff"};
const respond=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
const invalid=()=>respond({error:"Invalid staff credentials."},401);
// HMAC-keyed network hints are only a secondary quota; global limits remain authoritative.
async function networkDigest(req: Request, secret: string): Promise<string> {
  const hint=(req.headers.get("cf-connecting-ip")||req.headers.get("x-real-ip")||req.headers.get("x-forwarded-for")?.split(",")[0]||"unknown").trim().slice(0,128);
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const bytes=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode("v56-edge:"+hint));
  return [...new Uint8Array(bytes)].map(n=>n.toString(16).padStart(2,"0")).join("");
}
const departments=new Set(["kmc","kwsc","kelectric","ssgc","sswmb","sbca"]);
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS") return new Response(null,{status:204,headers});
 if(req.method!=="POST") return respond({error:"Method not allowed."},405);
 try {
  const url=Deno.env.get("SUPABASE_URL"), service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), anon=Deno.env.get("SUPABASE_ANON_KEY");
  if(!url||!service||!anon) return respond({error:"Authentication temporarily unavailable."},503);
  const quota=await fetch(url+"/rest/v1/rpc/v56_edge_request_quota",{method:"POST",headers:{"Content-Type":"application/json",apikey:service,Authorization:"Bearer "+service},body:JSON.stringify({p_kind:"staff-exchange",p_client_hash:await networkDigest(req,service)})});
  if(!quota.ok)return respond({error:"Authentication temporarily unavailable."},503);
  if(await quota.json()!==true)return respond({error:"Too many attempts. Try again later."},429);
  if(Number(req.headers.get("content-length")||0)>8192||!req.body)return respond({error:"Invalid request."},400);
  const reader=req.body.getReader(); const chunks:Uint8Array[]=[]; let size=0;
  try { while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192){await reader.cancel();return respond({error:"Invalid request."},400);}chunks.push(value);} } finally {reader.releaseLock();}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  const raw=new TextDecoder().decode(bytes);
  let b;try{b=JSON.parse(raw)}catch{return respond({error:"Invalid request."},400)}
  const identifier=typeof b?.identifier==="string"?b.identifier.trim().toLowerCase():"";
  const department=typeof b?.department==="string"?b.department.trim().toLowerCase():"";
  const password=typeof b?.password==="string"?b.password:"";
  const captchaToken=typeof b?.captchaToken==='string'?b.captchaToken:undefined;
  if(b?.captchaToken!==undefined&&(!captchaToken||captchaToken.length>2048))return invalid();
  if(!identifier||identifier.length>120||!departments.has(department)||!password||password.length>512) return invalid();
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(service),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const digest=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(department+":"+identifier));
  const hash=Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,"0")).join("");
  const prepared=await fetch(url+"/rest/v1/rpc/v24_staff_login_prepare",{method:"POST",headers:{"Content-Type":"application/json",apikey:service,Authorization:"Bearer "+service},body:JSON.stringify({p_identifier:identifier,p_department:department,p_key_hash:hash})});
  if(!prepared.ok) return respond({error:"Authentication temporarily unavailable."},503);
  const result=await prepared.json();
  if(result?.allowed!==true) return respond({error:"Too many attempts. Try again later."},429);
  const known=typeof result.email==="string"&&typeof result.user_id==="string";
  const email=known?result.email:"missing-"+hash.slice(0,32)+"@example.invalid";
  const auth=await fetch(url+"/auth/v1/token?grant_type=password",{method:"POST",headers:{"Content-Type":"application/json",apikey:anon},body:JSON.stringify({email,password,...(captchaToken?{gotrue_meta_security:{captcha_token:captchaToken}}:{})})});
  if(!auth.ok) return auth.status===429?respond({error:"Too many attempts. Try again later."},429):invalid();
  const session=await auth.json();
  if(!known||session.user?.id!==result.user_id||typeof session.access_token!=="string"||typeof session.refresh_token!=="string") return invalid();
  return respond({access_token:session.access_token,refresh_token:session.refresh_token});
 } catch {return respond({error:"Authentication temporarily unavailable."},503);}
});
