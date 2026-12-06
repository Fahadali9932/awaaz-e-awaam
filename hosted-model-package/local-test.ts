import {classify} from "./runtime.ts";
const a=JSON.parse(await Deno.readTextFile("runtime-verification/fixtures.json"));
let mismatches=0,unsafe=0;const times:number[]=[];
for(const f of a){const t=performance.now(),p=classify(f.text);times.push(performance.now()-t);
if(p.review!==f.prediction.review||JSON.stringify(p.predicted)!==JSON.stringify(f.prediction.predicted))mismatches++;
if(f.needs_review&&!p.review)unsafe++;}
times.sort((a,b)=>a-b);
console.log("HOSTED_PACKAGE_TEST "+JSON.stringify({n:a.length,mismatches,unsafe,mean_ms:times.reduce((a,b)=>a+b,0)/times.length,p95_ms:times[Math.ceil(.95*times.length)-1]}));
if(mismatches)throw Error("Packaged runtime mismatch");
