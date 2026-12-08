import {decidePhaseA2} from "./decision_v2.ts";
import {analyzeAssertions,clauses} from "./assertions.ts";
import {cases} from "./challenge.ts";
import {build} from "./stress.ts";
import {type V11ModelArtifact} from "../../supabase/functions/_shared/v11-engine.ts";
import model from "../../supabase/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
const artifact=model as unknown as V11ModelArtifact;
function assert(x:unknown,m:string){if(!x)throw Error(m);}
function eq(a:unknown,b:unknown,m:string){assert(JSON.stringify(a)===JSON.stringify(b),m+" expected="+JSON.stringify(b)+" actual="+JSON.stringify(a));}
Deno.test("v2 exact asset scope and polarity",()=>{
 const a=analyzeAssertions("Gas pipeline leak hai. Sarak mein koi gaddha nahi. Kachra jama hai.");
 eq(a.active,["ssgc","sswmb"],"active");
 assert(a.assertions.some(x=>x.department==="kmc"&&x.status==="negated"),"road negative");
 assert(!a.active.includes("kwsc"),"gas pipe owner");
});
Deno.test("v2 causal consequence never deletes a separate repair",()=>{
 const a=analyzeAssertions("Bijli band hai jis ki wajah se pani ki motor band hai. Alag se manhole choke hai.");
 eq(a.active,["kelectric","kwsc"],"independent sewer");
 assert(a.assertions.some(x=>x.department==="kwsc"&&x.status==="consequence"),"motor consequence");
});
Deno.test("v2 uncertain history and explicit third issue defer",()=>{
 for(const t of ["Pehle gas ka masla tha. Alag se sarak toot gayi hai.","Pani ki supply band hai. Pata nahi gas ka masla theek hua ya nahi.","Road toot gayi; gas band; kachra jama hai.","Gas band hai. Another issue is something else is wrong."]){
  const d=decidePhaseA2(t,artifact);assert(d.state!=="ready","unsafe decision "+d.reason);eq(d.departments,[],"review route");
 }
});
Deno.test("v2 bounded evidence, deterministic result and no PII echo",()=>{
 const text="PRIVATE_TEST_SENTINEL 03009999999 gas band hai. Alag se kachra jama hai.";
 const d=decidePhaseA2(text,artifact);eq(d,decidePhaseA2(text,artifact),"determinism");
 assert(!JSON.stringify(d).includes("PRIVATE_TEST_SENTINEL")&&!JSON.stringify(d).includes("03009999999"),"echo");
 for(const e of d.evidence)assert(e.start>=0&&e.end<=text.trim().length&&e.start<e.end,"offset");
 for(const p of clauses(text))eq(text.slice(p.start,p.end),p.text,"clause offset");
 for(const t of ["","a".repeat(8193),"a ".repeat(201),"road\u0000broken"])eq(decidePhaseA2(t,artifact).state,"invalid","input");
});
Deno.test("v2 route invariants across all regression fixtures",()=>{
 for(const c of [...cases,...build("evaluation")]){
  const d=decidePhaseA2(c.text,artifact);
  assert(d.departments.length<=2,"cap");
  assert(d.state==="ready"||d.departments.length===0,"review route");
  assert(d.state!=="ready"||d.departments.every(x=>d.evidence.some(e=>e.department===x&&e.status==="active")),"missing assertion");
  assert(d.evidence.every(e=>e.start>=0&&e.end<=c.text.trim().length&&e.end>e.start),"bounds");
 }
});
