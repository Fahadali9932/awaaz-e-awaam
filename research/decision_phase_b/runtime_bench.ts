/** Inference-only process, never trains or retains the full training corpus. */
import {buildEvaluation} from "./behavioral_eval_graph.ts";
import {decompress,type Compact} from "./compact.ts";
import {decideScoped} from "./scoped_policy.ts";
import {type Thresholds} from "./policy.ts";
import {decideV4} from "../decision_phase_a/decision_v4.ts";
import {train as trainPrototypes,type Catalog} from "../decision_phase_a/prototypes.ts";
import {type V11ModelArtifact} from "../../supabase/functions/_shared/v11-engine.ts";
import rawModel from "../../supabase/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
const artifact=rawModel as unknown as V11ModelArtifact;
if(import.meta.main){
 const [mode,catalogPath,dir]=Deno.args;
 if(mode!=="v4"&&mode!=="candidate")throw Error("invalid mode");
 const proto=trainPrototypes(JSON.parse(await Deno.readTextFile(catalogPath)) as Catalog);
 const report=JSON.parse(await Deno.readTextFile(dir+"/report.json"));
 const model=mode==="candidate"?await decompress(JSON.parse(await Deno.readTextFile(dir+"/compact-model.json")) as Compact):null;
 const threshold=report.threshold as Thresholds;
 const inputs=buildEvaluation(600,10973051).map(x=>x.text);
 const run=(s:string)=>mode==="candidate"?decideScoped(s,artifact,proto,model!,threshold):decideV4(s,artifact,proto,{score:.12,margin:.02});
 for(const s of inputs.slice(0,30))run(s);
 const before=Deno.memoryUsage().rss;let peak=before;const times:number[]=[];
 for(let i=0;i<inputs.length;i++){
  const t=performance.now(),d=run(inputs[i]);times.push(performance.now()-t);
  if(d.departments.length>2||d.state!=="ready"&&d.departments.length)throw Error("route invariant");
  if(i%20===0)peak=Math.max(peak,Deno.memoryUsage().rss);
 }
 const after=Deno.memoryUsage().rss;peak=Math.max(peak,after);times.sort((a,b)=>a-b);
 const result={mode,scope:"separate Deno inference process, synthetic data, not hosted edge measurement",n:inputs.length,rssBeforeBytes:before,rssAfterBytes:after,observedPeakRssBytes:peak,p50Ms:times[Math.floor(times.length*.5)],p95Ms:times[Math.floor(times.length*.95)]};
 await Deno.writeTextFile(dir+"/runtime-"+mode+".json",JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}
