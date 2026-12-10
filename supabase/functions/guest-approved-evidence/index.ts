import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 try{
  if(!req.body)return reply({error:"Invalid receipt"},400);
  const reader=req.body.getReader();let size=0;const chunks:Uint8Array[]=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>512){await reader.cancel();return reply({error:"Invalid receipt"},400);}chunks.push(value);}}finally{reader.releaseLock();}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  const {receipt}=JSON.parse(new TextDecoder().decode(bytes));
  if(typeof receipt!=="string"||!/^\d{24}$/.test(receipt))return reply({error:"Invalid receipt"},400);
  const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!key)return reply({error:"Evidence unavailable"},503);
  const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await admin.rpc("v51_guest_approved_evidence",{p_receipt:receipt});
  if(error||!Array.isArray(data))return reply({error:"Evidence unavailable"},503);
  const photos=await Promise.all(data.map(async(row)=>{
   const {data:signed,error:signError}=await admin.storage.from("department-work-proof-private").createSignedUrl(row.storage_path,120);
   if(signError||!signed?.signedUrl)throw new Error("Signing failed");
   return {department:row.department_name,reviewedAt:row.reviewed_at,url:signed.signedUrl};
  }));
  return reply({photos});
 }catch{return reply({error:"Evidence unavailable"},503);}
});
