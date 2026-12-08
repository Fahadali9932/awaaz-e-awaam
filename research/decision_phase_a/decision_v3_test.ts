import {fitReliability,applySelectiveGate,type Result} from "./decision_v3.ts";
import {canonicalize} from "./concepts.ts";
import {train,classifyPrototype,type Catalog} from "./prototypes.ts";
function assert(x:unknown,m:string){if(!x)throw Error(m);}
Deno.test("selective gate rejects weak, insufficient and forged evidence",()=>{
 const ready:Result={state:"ready",departments:["kmc"],reason:"test",confidence:"corroborated"};
 assert(applySelectiveGate(ready,fitReliability(20,20)).state==="review","small sample");
 assert(applySelectiveGate(ready,fitReliability(100,80)).state==="review","weak precision");
 assert(applySelectiveGate(ready,{sampleCount:20,correctCount:20,lower95:1,eligible:true}).state==="review","forged flags");
 assert(applySelectiveGate(ready,fitReliability(100,100)).state==="ready","qualified group");
 assert(applySelectiveGate({...ready,confidence:"rule_only"},fitReliability(100,100)).state==="review","uncorroborated");
 assert(applySelectiveGate({...ready,departments:["kmc","ssgc","kwsc"]},fitReliability(100,100)).departments.length===0,"cap");
});
Deno.test("concept normalizer preserves explicit scope markers",()=>{
 const t=canonicalize("بجلی نہیں آ رہی۔ اس کے علاوہ گیس بند ہے۔");
 assert(t.includes("bijli")&&t.includes("nahi")&&t.includes("separately")&&t.includes("gas"),"translation scope");
 assert(canonicalize("it is not true that the sewer is overflowing").includes("not true"),"negation");
 assert(canonicalize("water supply has stopped").includes("water")&&canonicalize("water supply has stopped").includes("band"),"service outage");
});
Deno.test("prototype model never includes validation or test families",()=>{
 const c=Object.fromEntries(["kelectric","kmc","kwsc","sbca","ssgc","sswmb"].map(d=>[d,Array.from({length:10},(_,i)=>["family"+i,d+" token "+i,d+" example "+i,d+" phrase "+i])])) as Catalog;
 const m=train(c);assert(m.familyCount===36&&m.prototypes.length===108,"family split");
 assert(m.prototypes.every(p=>!/[6-9]$/u.test(p.family)),"heldout leak");
 assert(classifyPrototype("kelectric token",m)[0].dept==="kelectric","learned signal");
});
