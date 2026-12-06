// Offline Deno parity check only. No HTTP endpoints, no citizen data, no database writes.
import * as ort from "npm:onnxruntime-web@1.22.0/wasm";
import { blake2s } from "npm:@noble/hashes@1.8.0/blake2s";
import { pathToFileURL } from "node:url";
const root="runtime-verification";
const cfg=JSON.parse(await Deno.readTextFile(root+"/config.json"));
const fixtures=JSON.parse(await Deno.readTextFile(root+"/fixtures.json"));
const gate=JSON.parse(await Deno.readTextFile(root+"/research-gate.json"));
ort.env.wasm.numThreads=1;
ort.env.wasm.proxy=false;
// Use only locally installed runtime assets, not a CDN or external model service.
const dist=pathToFileURL(Deno.cwd()+"/node_modules/onnxruntime-web/dist/").href;
ort.env.wasm.wasmPaths=dist;
ort.env.wasm.wasmBinary=await Deno.readFile("node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm");
const options={executionProviders:["wasm"],graphOptimizationLevel:"all"} as const;
const original=await ort.InferenceSession.create(await Deno.readFile(root+"/original.onnx"),{...options,executionProviders:["wasm"]});
const candidate=await ort.InferenceSession.create(await Deno.readFile(root+"/candidate.onnx"),{...options,executionProviders:["wasm"]});
function tokenize(t:string,v:Record<string,number>){
 const tokens=Array.from(t.matchAll(/[\p{L}\p{N}_]+|[^\p{L}\p{N}_\s]/gu),m=>m[0].normalize("NFKC").toLowerCase().replace(/ß/g,"ss").replace(/ς/g,"σ"));
 if(tokens.length<4||tokens.length>512)throw new Error("Unsupported token count for this offline prototype");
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
function inputs(e:{ids:number[],chars:number[][]}){
 return {w:new ort.Tensor("int64",BigInt64Array.from(e.ids,BigInt),[1,e.ids.length]),ch:new ort.Tensor("int64",BigInt64Array.from(e.chars.flat(),BigInt),[1,e.ids.length,12])};
}
const arr=(o:ort.Tensor)=>Array.from(o.data as Float32Array);
const argmax=(x:number[])=>x.reduce((i,v,j)=>v>x[i]?j:i,0);
function labels(s:number[],count:number,mode:string,threshold:number){
 const r=mode==="count"?s.map((_,i)=>i).sort((a,b)=>s[b]-s[a]||a-b).slice(0,count):s.map((_,i)=>i).filter(i=>s[i]>=threshold);
 return r.map(i=>cfg.departments[i]).sort();
}
async function evaluate(f:any){
 const oe=tokenize(f.text,cfg.original.vocab),ce=tokenize(f.text,cfg.candidate.vocab);
 const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
 const tokenParity=equal(oe.ids,f.original_ids)&&equal(ce.ids,f.candidate_ids)&&equal(ce.chars,f.chars)&&equal(oe.chars,f.chars);
 const old=await original.run(inputs(oe)),now=await candidate.run(inputs(ce));
 const op=cfg.original.policy,p=cfg.candidate.policy;
 const ol=labels(arr(old.label),argmax(arr(old.count)),op.mode,op.label_threshold);
 const oldReview=arr(old.review)[0]>=op.review_threshold||ol.length===0||ol.length>2;
 const count=argmax(arr(now.count)),s=arr(now.label),co=arr(now.count),rv=arr(now.review)[0],compound=arr(now.compound)[0];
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
const memory=Deno.memoryUsage(),size=(await Deno.stat(root+"/original.onnx")).size+(await Deno.stat(root+"/candidate.onnx")).size;
const report={fixtures:rows.length,token_mismatches:rows.filter(r=>!r.tokenParity).length,decision_mismatches:rows.filter(r=>!r.decisionParity).length,max_score_error:Math.max(...rows.map(r=>r.maxError)),unsafe_auto:rows.filter(r=>r.unsafeAuto).length,mean_ms:times.reduce((a,b)=>a+b,0)/times.length,p95_ms:times[Math.ceil(.95*times.length)-1],rss_bytes:memory.rss,model_bytes:size,research_gate:gate,production_activation:false};
const blockers=[...gate.blockers];
if(!gate.eligible)blockers.push("Frozen research acceptance gate failed");
if(report.token_mismatches||report.decision_mismatches||report.max_score_error>.001)blockers.push("Deno parity failure");
if(report.mean_ms>=5||report.p95_ms>=10)blockers.push("Deno latency budget");
if(report.rss_bytes>128*1024*1024)blockers.push("Deno process RSS budget");
if(report.unsafe_auto)blockers.push("Unsafe automatic routing in parity fixtures");
await Deno.writeTextFile(root+"/deno-report.json",JSON.stringify({...report,blockers,activation_eligible:blockers.length===0},null,2));
await Deno.writeTextFile(root+"/deno-predictions.json",JSON.stringify(rows));
console.log("PORT_RESULT "+JSON.stringify({...report,blockers,activation_eligible:blockers.length===0}));
await original.release();await candidate.release();
