// Offline academic worker. Uses the frozen, actual production draft assessment.
import {assessComplaintDraft,type V11ModelArtifact} from "../../supabase/functions/_shared/v11-engine.ts";
import model from "../../supabase/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
const artifact=model as unknown as V11ModelArtifact;
const allowed=new Set(["kmc","kwsc","kelectric","ssgc","sswmb","sbca"]);
export function decision(text:string){
  const u=assessComplaintDraft(text,artifact);
  if(u.state==="invalid")return {state:"invalid",departments:[],reason:u.reason};
  if(u.state==="ask")return {state:"ask",departments:[],reason:u.question.id};
  if(u.state==="review")return {state:"review",departments:[],reason:u.reason};
  const ds=[...new Set(u.departments)].sort();
  if(u.prediction.needsReview||ds.length===0||ds.length>2||ds.some(d=>!allowed.has(d))){
    return {state:"review",departments:[],reason:"ROUTING_CAP"};
  }
  return {state:"ready",departments:ds,reason:null};
}
function run(o:unknown){
  if(typeof o!=="object"||o===null||Array.isArray(o))throw Error("invalid IPC");
  const r=o as Record<string,unknown>;
  if(Object.keys(r).sort().join(",")!=="normalized,text"||typeof r.text!=="string"||typeof r.normalized!=="string"||r.text.length>16384||r.normalized.length>32768)throw Error("invalid IPC");
  const begin=performance.now();
  const raw=decision(r.text);
  const original_ms=performance.now()-begin;
  const changed=r.text!==r.normalized;
  const t=performance.now();
  const shadow=changed?decision(r.normalized):raw;
  const shadow_ms=changed?performance.now()-t:0;
  return {pid:Deno.pid,decision:raw,shadow,changed,agreement:JSON.stringify(raw)===JSON.stringify(shadow),original_ms,shadow_ms};
}
if(import.meta.main){
  console.log(JSON.stringify({ready:true,pid:Deno.pid}));
  let buf="";
  for await(const chunk of Deno.stdin.readable.pipeThrough(new TextDecoderStream("utf-8",{fatal:true}))){
    buf+=chunk;
    let i;
    while((i=buf.indexOf("\n"))>=0){
      const line=buf.slice(0,i);buf=buf.slice(i+1);
      if(line.length>262144){console.log('{"error":"INVALID_IPC"}');continue;}
      try{console.log(JSON.stringify(run(JSON.parse(line))));}
      catch{console.log('{"error":"INFERENCE_FAILURE"}');}
    }
    if(buf.length>262144)throw Error("IPC line limit");
  }
}
