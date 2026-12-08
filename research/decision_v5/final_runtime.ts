/** Isolated graph-only inference process. No model artifact or training data loaded. */
import {buildFinalChallenge} from "./final_challenge.ts";
import {decideGraph} from "./graph_engine.ts";
const [dir]=Deno.args;
const inputs=buildFinalChallenge().map(r=>r.text);
for(const t of inputs.slice(0,30))decideGraph(t);
const before=Deno.memoryUsage().rss,times:number[]=[];let peak=before;
for(let repeat=0;repeat<3;repeat++)for(const s of inputs){
 const t=performance.now(),d=decideGraph(s);times.push(performance.now()-t);
 if(d.departments.length>2||d.state!=="ready"&&d.departments.length)throw Error("route invariant");
 if(times.length%20===0)peak=Math.max(peak,Deno.memoryUsage().rss);
}
const after=Deno.memoryUsage().rss;peak=Math.max(peak,after);times.sort((a,b)=>a-b);
const result={scope:"isolated Deno graph-only research process, not actual hosted edge",n:times.length,p50Ms:times[Math.floor(times.length*.5)],p95Ms:times[Math.floor(times.length*.95)],rssBeforeBytes:before,rssAfterBytes:after,observedPeakRssBytes:peak,additionalRuntimeModelBytes:0};
await Deno.writeTextFile(dir+"/runtime.json",JSON.stringify(result,null,2));console.log("V5_RUNTIME "+JSON.stringify(result));
