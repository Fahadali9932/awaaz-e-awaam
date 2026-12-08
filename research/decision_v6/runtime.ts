/** Benchmark isolated graph inference, without generating 60k cases. */
import {buildFinal} from "./final_oracle.ts";
import {decideV6} from "./graph_engine.ts";
const inputs=buildFinal().map(x=>x.text);
for(const t of inputs)decideV6(t);
const times:number[]=[];let rss=Deno.memoryUsage().rss;
for(let i=0;i<30;i++)for(const t of inputs){const a=performance.now(),d=decideV6(t);times.push(performance.now()-a);if(d.departments.length>2||d.state!=="ready"&&d.departments.length)throw Error("routing invariant");if(times.length%32===0)rss=Math.max(rss,Deno.memoryUsage().rss);}
times.sort((a,b)=>a-b);rss=Math.max(rss,Deno.memoryUsage().rss);
const p={n:times.length,p50:times[Math.floor(times.length*.5)],p95:times[Math.floor(times.length*.95)],peakRss:rss,additionalWeights:0,scope:"isolated Deno process, short synthetic complaints, not hosted edge"};
console.log("V6_RUNTIME "+JSON.stringify(p));if(p.p50>=5||p.p95>=15||p.peakRss>=180*1024*1024)Deno.exit(2);
