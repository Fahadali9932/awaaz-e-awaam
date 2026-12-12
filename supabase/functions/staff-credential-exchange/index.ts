// Staging staff credential exchange. No account identifiers are returned before authentication.
const headers={"Content-Type":"application/json","Cache-Control":"no-store","Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","X-Content-Type-Options":"nosniff"};
const respond=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
const invalid=()=>respond({error:"Invalid staff credentials."},401);
const departments=new Set(["kmc","kwsc","kelectric","ssgc","sswmb","sbca"]);
function clientHint(req:Request):string{return (req.headers.get("cf-connecting-ip")||req.headers.get("x-real-ip")||req.headers.get("x-forwarded-for")?.split(",")[0]||"unknown").trim().slice(0,128);}
async function hmacHex(key:CryptoKey,value:string):Promise<string>{
 const bytes=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(value));
 return [...new Uint8Array(bytes)].map(n=>n.toString(16).padStart(2,"0")).join("");
}
async function readBoundedBody(req:Request):Promise<{body:Record<string,unknown>|null;badRequest:boolean}>{
 if(Number(req.headers.get("content-length")||0)>8192||!req.body)return {body:null,badRequest:true};
 const reader=req.body.getReader();const chunks:Uint8Array[]=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192){await reader.cancel();return {body:null,badRequest:true};}chunks.push(value);}}
 finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 try{const parsed=JSON.parse(new TextDecoder().decode(bytes));if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))return {body:null,badRequest:true};return {body:parsed as Record<string,unknown>,badRequest:false};}
 catch{return {body:null,badRequest:true};}
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return respond({error:"Method not allowed."},405);
 try{
  const url=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),anon=Deno.env.get("SUPABASE_ANON_KEY");
  if(!url||!service||!anon)return respond({error:"Authentication temporarily unavailable."},503);
  const {body,badRequest}=await readBoundedBody(req);
  const identifier=typeof body?.identifier==="string"?body.identifier.trim().toLowerCase():"";
  const department=typeof body?.department==="string"?body.department.trim().toLowerCase():"";
  const password=typeof body?.password==="string"?body.password:"";
  const captchaToken=typeof body?.captchaToken==="string"?body.captchaToken:undefined;
  const captchaValid=body?.captchaToken===undefined||(!!captchaToken&&captchaToken.length<=2048);
  const payloadValid=!badRequest&&captchaValid&&!!identifier&&identifier.length<=120&&departments.has(department)&&!!password&&password.length<=512;
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(service),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const [clientHash,keyHash]=await Promise.all([hmacHex(key,"v56-edge:"+clientHint(req)),hmacHex(key,department+":"+identifier)]);
  const prepared=await fetch(url+"/rest/v1/rpc/v57_staff_login_prepare",{method:"POST",
   headers:{"Content-Type":"application/json",apikey:service,Authorization:"Bearer "+service},
   body:JSON.stringify({p_identifier:identifier,p_department:department,p_key_hash:keyHash,p_client_hash:clientHash,p_payload_valid:payloadValid})});
  if(!prepared.ok)return respond({error:"Authentication temporarily unavailable."},503);
  const result=await prepared.json();
  if(result?.reason==="rate_limited")return respond({error:"Too many attempts. Try again later."},429);
  if(badRequest)return respond({error:"Invalid request."},400);
  if(!payloadValid||result?.reason==="invalid")return invalid();
  if(result?.allowed!==true)return respond({error:"Too many attempts. Try again later."},429);
  const known=typeof result.email==="string"&&typeof result.user_id==="string";
  const email=known?result.email:"missing-"+keyHash.slice(0,32)+"@example.invalid";
  const auth=await fetch(url+"/auth/v1/token?grant_type=password",{method:"POST",headers:{"Content-Type":"application/json",apikey:anon},
   body:JSON.stringify({email,password,...(captchaToken?{gotrue_meta_security:{captcha_token:captchaToken}}:{})})});
  if(!auth.ok)return auth.status===429?respond({error:"Too many attempts. Try again later."},429):invalid();
  const session=await auth.json();
  if(!known||session.user?.id!==result.user_id||typeof session.access_token!=="string"||typeof session.refresh_token!=="string")return invalid();
  return respond({access_token:session.access_token,refresh_token:session.refresh_token});
 }catch{return respond({error:"Authentication temporarily unavailable."},503);}
});
