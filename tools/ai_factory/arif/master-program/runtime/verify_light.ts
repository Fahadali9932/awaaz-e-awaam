// Offline Deno parity check only. No HTTP endpoints, no citizen data, no database writes.
import { blake2s } from "npm:@noble/hashes@1.8.0/blake2s";
const root="runtime-verification";
const cfg=JSON.parse(await Deno.readTextFile(root+"/config.json"));
const fixtures=JSON.parse(await Deno.readTextFile(root+"/fixtures.json"));
const gate=JSON.parse(await Deno.readTextFile(root+"/research-gate.json"));
const before=Deno.memoryUsage().rss;
const bin=await Deno.readFile(root+"/kernel.wasm");
const {instance}=await WebAssembly.instantiate(bin,{math:{exp:Math.exp,log:Math.log}});
const ex=instance.exports as unknown as {memory:WebAssembly.Memory;word_ptr:()=>number;char_ptr:()=>number;output_ptr:()=>number;original:(n:number)=>number;candidate:(n:number)=>number};
function run(e:{ids:number[],chars:number[][]},which:"original"|"candidate"){
 const w=new Int32Array(ex.memory.buffer,ex.word_ptr(),e.ids.length),ch=new Int32Array(ex.memory.buffer,ex.char_ptr(),e.ids.length*12);
 w.set(e.ids);ch.set(e.chars.flat());if(!ex[which](e.ids.length))throw Error("Inference rejected token length");
 const r=Array.from(new Float32Array(ex.memory.buffer,ex.output_ptr(),which==="original"?14:15));
 return {label:r.slice(0,6),count:r.slice(6,13),review:r[13],compound:r[14]??0};
}
function tokenize(t:string,v:Record<string,number>){
 const tokens=Array.from(t.matchAll(/[\p{L}\p{N}_]+|[^\p{L}\p{N}_\s]/gu),m=>m[0].normalize("NFKC").toLowerCase().replace(/ß/g,"ss").replace(/ς/g,"σ"));
 if(tokens.length<1||tokens.length>512)throw new Error("Unsupported token count for this offline prototype");
 const ids=tokens.map(w=>Object.hasOwn(v,w)?v[w]:1);
 const chars=tokens.map(w=>{
  const cs=Array.from("^"+w+"$"),grams=new Set<string>();
  for(const n of [2,3,4])for(let i=0;i<=cs.length-n;i++)grams.add(cs.slice(i,i+n).join(""));
  const codes=new Set<number>();
  for(const g of grams){const h=blake2s(new TextEncoder().encode(g),{dkLen:4});codes.add(new DataView(h.buffer,h.byteOffset,4).getUint32(0,true)%8191+1);}
  const out=Array.from(codes).sort((a,b)=>a-b).slice(0,12);while(out.length<12)out.push(0);return out;
 });
 return {ids,chars};
}
const argmax=(x:number[])=>x.reduce((i,v,j)=>v>x[i]?j:i,0);
function labels(s:number[],count:number,mode:string,threshold:number){
 const r=mode==="count"?s.map((_,i)=>i).sort((a,b)=>s[b]-s[a]||a-b).slice(0,count):s.map((_,i)=>i).filter(i=>s[i]>=threshold);
 return r.map(i=>cfg.departments[i]).sort();
}
async function evaluate(f:any){
 const oe=tokenize(f.text,cfg.original.vocab),ce=tokenize(f.text,cfg.candidate.vocab);
 const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
 const tokenParity=equal(oe.ids,f.original_ids)&&equal(ce.ids,f.candidate_ids)&&equal(ce.chars,f.chars)&&equal(oe.chars,f.chars);
 const old=run(oe,"original"),now=run(ce,"candidate");
 const op=cfg.original.policy,p=cfg.candidate.policy;
 const ol=labels(old.label,argmax(old.count),op.mode,op.label_threshold);
 const oldReview=old.review>=op.review_threshold||ol.length===0||ol.length>2;
 const count=argmax(now.count),s=now.label,co=now.count,rv=now.review,compound=now.compound;
 let predicted=labels(s,count,p.mode,p.label);
 let review=rv>=p.review||count>=3||predicted.length===0||predicted.length>2;
 if(!review&&predicted.length===1&&compound<p.gate&&ol.length===1&&!oldReview){predicted=ol;review=oldReview;}
 const maxError=Math.max(...s.map((x,i)=>Math.abs(x-f.raw.label[i])),...co.map((x,i)=>Math.abs(x-f.raw.count[i])),Math.abs(rv-f.raw.review),Math.abs(compound-f.raw.compound));
 return {id:f.id,group:f.group,tokenParity,predicted,review,decisionParity:equal(predicted,f.prediction.predicted)&&review===f.prediction.review,maxError,unsafeAuto:f.needs_review&&!review};
}
for(const f of fixtures.slice(0,5))await evaluate(f);
const rows=[],times=[];
for(const f of fixtures){const t=performance.now();rows.push(await evaluate(f));times.push(performance.now()-t);}
times.sort((a,b)=>a-b);
const memory=Deno.memoryUsage(),size=bin.length;
const report={fixtures:rows.length,token_mismatches:rows.filter(r=>!r.tokenParity).length,decision_mismatches:rows.filter(r=>!r.decisionParity).length,max_score_error:Math.max(...rows.map(r=>r.maxError)),unsafe_auto:rows.filter(r=>r.unsafeAuto).length,mean_ms:times.reduce((a,b)=>a+b,0)/times.length,p95_ms:times[Math.ceil(.95*times.length)-1],rss_bytes:memory.rss,incremental_rss_bytes:Math.max(0,memory.rss-before),wasm_memory_bytes:ex.memory.buffer.byteLength,model_bytes:size,research_gate:gate,production_activation:false};
// Deployment engineering budgets revised after checking the hosted platform's 256 MB limit.
// This is a local process RSS proxy, not an actual Edge isolate measurement.
// Reserve substantial headroom for auth, privacy, database and request handling.
const budget={mean_ms:25,p95_ms:50,rss_bytes:192*1024*1024,incremental_rss_bytes:96*1024*1024,platform_memory_mb:256,source:"https://supabase.com/docs/guides/functions/limits"};
const performanceChecks={mean:report.mean_ms<budget.mean_ms,p95:report.p95_ms<budget.p95_ms,memory:report.rss_bytes<=budget.rss_bytes,incremental:report.incremental_rss_bytes<=budget.incremental_rss_bytes};
const blockers=gate.blockers.filter((b:string)=>b!=="Python long CPU latency budget"); // historical Python speed target superseded; all safety and quality gates retained
const performanceEligible=Object.values(performanceChecks).every(Boolean);
if(!gate.eligible)blockers.push("Frozen research acceptance gate failed");
if(report.token_mismatches||report.decision_mismatches||report.max_score_error>.001)blockers.push("Deno parity failure");
if(!performanceChecks.mean||!performanceChecks.p95)blockers.push("Revised Deno latency budget");
if(!performanceChecks.memory||!performanceChecks.incremental)blockers.push("Revised Deno memory budget");
if(report.unsafe_auto)blockers.push("Unsafe automatic routing in parity fixtures");
await Deno.writeTextFile(root+"/light-report.json",JSON.stringify({...report,budget,performanceChecks,performanceEligible,blockers,activation_eligible:blockers.length===0},null,2));
await Deno.writeTextFile(root+"/light-predictions.json",JSON.stringify(rows));
console.log("LIGHT_RESULT "+JSON.stringify({...report,budget,performanceChecks,performanceEligible,blockers,activation_eligible:blockers.length===0}));

