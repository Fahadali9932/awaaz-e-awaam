import {sourceSpans,decideV4} from "./decision_v4.ts";
import {normalizeV4,ontologyEvidence} from "./ontology_v4.ts";
import {train,type Catalog} from "./prototypes.ts";
import {type V11ModelArtifact} from "../../supabase/functions/_shared/v11-engine.ts";
import model from "../../supabase/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
const artifact=model as unknown as V11ModelArtifact;
const catalog=Object.fromEntries(["kelectric","kmc","kwsc","sbca","ssgc","sswmb"].map(d=>[d,Array.from({length:6},(_,i)=>["family"+i,d+" token "+i,d+" sample "+i,d+" phrase "+i])])) as Catalog;
const m=train(catalog);
const run=(t:string)=>decideV4(t,artifact,m,{score:.12,margin:.02});
function check(x:unknown,message:string){if(!x)throw Error(message);}
Deno.test("source spans preserve exact raw text across multilingual boundaries",()=>{
 const raw="  Bijli band hai. Alag se پانی کی لائن بند ہے۔";
 const result=sourceSpans(raw);
 check(result.groups===2,"group count");
 for(const p of result.spans)check(raw.slice(p.start,p.end)===p.text,"offset mapping");
 check(sourceSpans("Gas band hai. Alag se").dangling,"dangling");
});
Deno.test("owned pipe and municipal illumination do not create an extra department",()=>{
 const a=ontologyEvidence("Gas service pipe burst hai.");
 check(a.some(x=>x.department==="ssgc"&&x.fault),"gas");
 check(!a.some(x=>x.department==="kwsc"),"incorrect water owner");
 const b=ontologyEvidence("Street light band hai.");
 check(b.some(x=>x.department==="kmc"&&x.fault),"municipal");
 check(!b.some(x=>x.department==="kelectric"),"incorrect electricity owner");
});
Deno.test("v4 enforces review and source evidence invariants",()=>{
 for(const t of ["Bijli band hai. Alag se gas band hai. Alag se sarak toot gayi hai.","Road toot gayi hai. Another issue is","Pehle ye masla tha ke gas band hai. Alag se sarak toot gayi hai."]){
  const d=run(t);check(d.state!=="ready"&&d.departments.length===0,"unsafe route "+d.reason);
 }
 const text="PRIVATE_TEST_SENTINEL 03009999999 gas band hai. Alag se kachra jama hai.";
 const d=run(text);check(!JSON.stringify(d).includes("PRIVATE_TEST_SENTINEL")&&!JSON.stringify(d).includes("03009999999"),"raw text leak");
 for(const u of d.units)check(u.start>=0&&u.end<=text.length&&u.start<u.end,"span");
 check(d.state!=="ready"||d.departments.length<=2,"cap");
 check(JSON.stringify(d)===JSON.stringify(run(text)),"determinism");
});
Deno.test("multilingual normalization retains explicit fault and negation",()=>{
 const t=normalizeV4("گیس نہیں آ رہی۔ ٹرانسفارمر خراب ہے۔");
 check(t.includes("gas")&&t.includes("nahi")&&t.includes("transformer")&&t.includes("kharab"),"concept mapping");
});

Deno.test("joined civic tokens and informal spelling preserve independent ownership",()=>{
 const parsed=sourceSpans("Underpasski deewar gir rahi aur alag masla ye hy feederbar bar trip kar raha.");
 check(parsed.groups===2,"informal connector");
 const a=run("Underpasski deewar gir rahi aur alag masla ye hy feederbar bar trip kar raha.");
 check(a.state==="ready"&&JSON.stringify(a.departments)==='["kelectric","kmc"]',"joined route");
 const b=run("municipalwater connection band hai. Alag se gasservice pipe phat gaya.");
 check(b.state==="ready"&&JSON.stringify(b.departments)==='["kwsc","ssgc"]',"joined independent utilities");
 const c=run("سروس تار سے چنگاری نکل رہی ہے۔ اس کے علاوہ گیس کا سروس پائپ پھٹ گیا ہے۔");
 check(c.state==="ready"&&JSON.stringify(c.departments)==='["kelectric","ssgc"]',"Urdu asset scope");
 const d=run("پلاسٹک اور گندگی جمع ہے۔");
 check(d.state==="ready"&&JSON.stringify(d.departments)==='["sswmb"]',"Urdu substring not bridge");
});
Deno.test("completion scope excludes unrelated waiting but not subsequent recurrence",()=>{
 const a=run("Still waiting. The earlier issue was that the water pipeline burst but that issue has now been fixed. Gas band hai.");
 check(a.state==="ready"&&JSON.stringify(a.departments)==='["ssgc"]',"historical completion");
 const b=run("The earlier issue was that the gas pipe burst but that issue has now been fixed. Maybe it is broken again. Water supply band hai.");
 check(b.state!=="ready","uncertain recurrence");
});
