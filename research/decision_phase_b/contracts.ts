/**
 * Phase B research data contracts. No database, network, identity or live feedback access.
 * Graph labels derive from scenario roles, not from predictions or department words.
 */
export const DEPTS=["kelectric","kmc","kwsc","sbca","ssgc","sswmb"] as const;
export type Dept=typeof DEPTS[number];
export const ROLES=["active","denied","resolved","context","consequence","uncertain"] as const;
export type Role=typeof ROLES[number];
export type Issue={id:string;dept:Dept;role:Role;family:string;parent?:string};
export type Unit={text:string;issues:Issue[]};
export type Scenario={id:string;partition:"train"|"calibration"|"evaluation";language:"roman_urdu"|"urdu"|"english"|"mixed";bucket:string;units:Unit[];text:string;expected:Dept[]|"defer";pair?:{baseId:string;relation:"invariant"|"changed"}};
export function routeGraph(units:Unit[]):Dept[]|"defer"{
 const issues=units.flatMap(u=>u.issues),ids=new Set<string>();
 for(const i of issues){
  if(ids.has(i.id)||!DEPTS.includes(i.dept)||!ROLES.includes(i.role)||!i.family)throw Error("invalid graph");
  ids.add(i.id);
 }
 for(const i of issues){
  if(i.role==="consequence"&&(!i.parent||!issues.some(j=>j.id===i.parent&&j.role==="active"&&j.id!==i.id)))throw Error("unbound causal effect");
  if(i.role!=="consequence"&&i.parent)throw Error("unexpected causal link");
 }
 const active=[...new Set(issues.filter(i=>i.role==="active").map(i=>i.dept))].sort();
 return issues.some(i=>i.role==="uncertain")||active.length===0||active.length>2?"defer":active;
}
export const same=(a:Dept[]|"defer",b:Dept[]|"defer")=>JSON.stringify(a==="defer"?a:[...a].sort())===JSON.stringify(b==="defer"?b:[...b].sort());
export const canonicalKey=(s:string)=>s.normalize("NFKC").toLowerCase().replace(/[\p{P}\p{S}\s]+/gu," ").trim();
export const sha256=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))).map(x=>x.toString(16).padStart(2,"0")).join("");
export function verifyPartitions(parts:Scenario[][]){
 const ids=new Set<string>(),texts=new Set<string>(),familyPartition=new Map<string,string>();
 for(const part of parts)for(const s of part){
  if(!s.id||ids.has(s.id))throw Error("duplicate id");ids.add(s.id);
  const key=canonicalKey(s.text);
  if(!key||texts.has(key))throw Error("duplicate normalized text");texts.add(key);
  if(!same(routeGraph(s.units),s.expected))throw Error("label disagrees with scenario graph");
  if(s.text!==s.units.map(u=>u.text).join(" "))throw Error("render mismatch");
  for(const i of s.units.flatMap(u=>u.issues)){
   const p=familyPartition.get(i.family);
   if(p&&p!==s.partition)throw Error("family leakage");
   familyPartition.set(i.family,s.partition);
  }
 }
 return {rows:ids.size,families:familyPartition.size};
}
export type FeedbackRecord={eventId:string;source:"verified_resolution"|"model_prediction"|"citizen_suggestion"|"synthetic_graph";text:string;departments:Dept[]|"defer";evidenceRef?:string;redacted:boolean;approval?:{signer:string;signature:string}};
const opaque=(v:unknown)=>typeof v==="string"&&/^[A-Za-z0-9_-]{3,100}$/u.test(v);
export function feedbackPayload(r:FeedbackRecord){return JSON.stringify([r.eventId,r.source,r.text,r.departments,r.evidenceRef??"",r.redacted]);}
export async function screenFeedback(r:FeedbackRecord,trustedKeys:ReadonlyMap<string,CryptoKey>):Promise<{accepted:boolean;reason:string}>{
 const reject=(reason:string)=>({accepted:false,reason});
 if(!r||!opaque(r.eventId)||typeof r.text!=="string"||!r.text.trim()||r.text.length>8192||r.text.trim().split(/\s+/u).length>200)return reject("invalid_record");
 if(r.source!=="verified_resolution")return reject("not_verified_operational_evidence");
 if(!r.redacted||/\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b|\b(?:\+?92[-\s]?)?0?3\d{2}[-\s]?\d{7}\b|\b\d{5}-\d{7}-\d\b/u.test(r.text))return reject("privacy_tripwire");
 if(r.departments!=="defer"&&(!Array.isArray(r.departments)||r.departments.length<1||r.departments.length>2||new Set(r.departments).size!==r.departments.length||r.departments.some(d=>!DEPTS.includes(d))))return reject("invalid_route");
 if(!opaque(r.evidenceRef)||!r.approval||!opaque(r.approval.signer)||!trustedKeys.has(r.approval.signer))return reject("untrusted_evidence");
 try{
  const sig=Uint8Array.from(atob(r.approval.signature),c=>c.charCodeAt(0));
  if(!await crypto.subtle.verify("HMAC",trustedKeys.get(r.approval.signer)!,sig,new TextEncoder().encode(feedbackPayload(r))))return reject("invalid_signature");
 }catch{return reject("invalid_signature");}
 return {accepted:true,reason:"authenticated_operational_label_not_human_gold"};
}
export async function quarantineFeedback(records:FeedbackRecord[],trustedKeys:ReadonlyMap<string,CryptoKey>,excludedTextKeys:ReadonlySet<string>){
 const accepted:FeedbackRecord[]=[],quarantine:{index:number;reason:string}[]=[];
 const seen=new Set<string>(),textKeys=new Set<string>();
 for(let index=0;index<records.length;index++){
  const r=records[index],verdict=await screenFeedback(r,trustedKeys);
  if(!verdict.accepted){quarantine.push({index,reason:verdict.reason});continue;}
  const k=canonicalKey(r.text);
  if(seen.has(r.eventId)||textKeys.has(k)||excludedTextKeys.has(k)){quarantine.push({index,reason:"duplicate_or_evaluation_overlap"});continue;}
  seen.add(r.eventId);textKeys.add(k);accepted.push(r);
 }
 return {accepted,quarantine};
}
