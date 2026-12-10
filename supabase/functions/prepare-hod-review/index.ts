import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "jsr:@supabase/supabase-js@2";
import {sanitizeComplaint} from "./privacy-engine.ts";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 const bearer=req.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
 if(!bearer)return reply({error:"Staff session required"},401);
 try{
  if(!req.body)return reply({error:"Invalid request"},400);
  const reader=req.body.getReader();let size=0;const chunks:Uint8Array[]=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>1024){await reader.cancel();return reply({error:"Invalid request"},400);}chunks.push(value);}}finally{reader.releaseLock();}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  const {departmentId,complaintId}=JSON.parse(new TextDecoder().decode(bytes));
  if(typeof departmentId!=="string"||!/^[-a-z0-9]{1,64}$/.test(departmentId)||typeof complaintId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(complaintId))return reply({error:"Invalid request"},400);
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!anon||!secret)return reply({error:"Review service unavailable"},503);
  const caller=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+bearer}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:allowed,error:accessError}=await caller.rpc("v53_hod_can_prepare_review",{p_department:departmentId,p_complaint:complaintId});
  if(accessError||allowed!==true)return reply({error:"Review access unavailable"},403);
  const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:c,error:ce}=await admin.from("complaints").select("id,status,updated_at,sanitized_description,redaction_flags,assigned_department_id,is_demonstration").eq("id",complaintId).maybeSingle();
  if(ce||!c||c.status!=="under_review"||c.assigned_department_id||c.is_demonstration)return reply({error:"Review no longer available"},409);
  if(c.sanitized_description!=="Complaint pending privacy review."&&c.sanitized_description?.trim()&&!c.redaction_flags?.uncertainRedaction&&!c.redaction_flags?.safetyHazard)return reply({prepared:true});
  const {data:p,error:pe}=await admin.from("complaint_citizen_private").select("raw_description,citizen_name,citizen_phone,citizen_email,residential_address").eq("complaint_id",complaintId).maybeSingle();
  if(pe||!p?.raw_description)return reply({prepared:false});
  const sanitized=sanitizeComplaint(p.raw_description,{citizenName:p.citizen_name,citizenPhone:p.citizen_phone,citizenEmail:p.citizen_email,residentialAddress:p.residential_address});
  // Fail closed on any remaining uncertain redaction, threat or exact known private detail.
  let safe=sanitized.sanitizedText;
  for(const value of [p.citizen_name,p.citizen_email,p.residential_address]){if(typeof value==="string"&&value.trim().length>=3){const escaped=value.trim().replace(/[.*+?^$${}()|[\]\\]/g,"\\$&");safe=safe.replace(new RegExp(escaped,"gi"),"[PRIVATE DETAIL REDACTED]");}}
  if(sanitized.flags.uncertainRedaction||sanitized.flags.safetyHazard||!safe.trim()||/\b\d{7,}\b|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(safe))return reply({prepared:false});
  const {data:stored,error:se}=await admin.rpc("v53_store_review_narrative",{p_complaint:complaintId,p_updated_at:c.updated_at,p_text:safe,p_flags:sanitized.flags});
  if(se)return reply({error:"Review preparation unavailable"},503);
  return reply({prepared:stored===true});
 }catch{return reply({error:"Review service unavailable"},503);}
});
