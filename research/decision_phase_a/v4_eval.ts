import {train,type Catalog} from "./prototypes.ts";
import {applySelectiveGate,fitReliability,type Thresholds} from "./decision_v3.ts";
import {decideV4} from "./decision_v4.ts";
import {assessComplaintDraft,type DepartmentId,type V11ModelArtifact} from "../../supabase/functions/_shared/v11-engine.ts";
import model from "../../supabase/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
import {cases} from "./challenge.ts";
import {build} from "./stress.ts";
const artifact=model as unknown as V11ModelArtifact;
type Sample={text:string;expected:DepartmentId[];review:boolean;bucket:string;language:string};
const correct=(r:Sample,state:string,ds:DepartmentId[])=>r.review?(state==="review"||state==="ask"):state==="ready"&&JSON.stringify([...new Set(ds)].sort())===JSON.stringify([...new Set(r.expected)].sort());
async function read(path:string):Promise<Sample[]>{return (await Deno.readTextFile(path)).trim().split("\n").map(x=>JSON.parse(x));}
if(import.meta.main){
 const catalog=JSON.parse(await Deno.readTextFile(Deno.args[0])) as Catalog;
 const model=train(catalog);
 if(model.familyCount!==36)throw Error("unexpected training family count");
 const validation=await read(Deno.args[1]),test=await read(Deno.args[2]);
 const samples=(rows:Sample[],thresholds:Thresholds)=>rows.map((r,id)=>{
  const t=performance.now();const d=decideV4(r.text,artifact,model,thresholds);const ms=performance.now()-t;
  if(d.departments.length>2||d.state!=="ready"&&d.departments.length)throw Error("unsafe route");
  return {id,bucket:r.bucket,language:r.language,review:r.review,expected:r.expected,...d,correct:correct(r,d.state,d.departments),ms};
 });
 type Row=ReturnType<typeof samples>[number];
 function metric(rows:Row[]){
  const ready=rows.filter(r=>r.state==="ready"),must=rows.filter(r=>r.review),ms=rows.map(r=>r.ms).sort((a,b)=>a-b);
  return {n:rows.length,correct:rows.filter(r=>r.correct).length,ready:ready.length,wrongReady:ready.filter(r=>!r.correct).length,requiredDefer:must.length,correctDefer:must.filter(r=>r.correct).length,p50Ms:ms[Math.floor(ms.length*.5)],p95Ms:ms[Math.floor(ms.length*.95)]};
 }
 // Thresholds selected exclusively against validation families, never test labels.
 const grid:Thresholds[]=[{score:.12,margin:.02},{score:.18,margin:.04},{score:.24,margin:.06},{score:.32,margin:.10}];
 const trial=grid.map(t=>({thresholds:t,...metric(samples(validation,t))})).sort((a,b)=>(b.correct-b.wrongReady)-(a.correct-a.wrongReady)||b.correct-a.correct);
 const thresholds=trial[0].thresholds;
 const cal=samples(validation,thresholds).filter(r=>r.state==="ready"&&r.confidence==="corroborated");
 const reliability=fitReliability(cal.length,cal.filter(r=>r.correct).length);
 const rssBefore=Deno.memoryUsage().rss;
 const rows=samples(test,thresholds);
 const grouped=(field:"language"|"bucket"|"confidence")=>Object.fromEntries([...new Set(rows.map(r=>r[field]))].map(k=>[k,metric(rows.filter(r=>r[field]===k))]));
 const challenge=cases.map(c=>({text:c.text,expected:c.expected==="defer"?[]:c.expected,review:c.expected==="defer",bucket:c.bucket,language:"mixed"}));
 const stress=build("evaluation").map(c=>({text:c.text,expected:c.expected==="defer"?[]:c.expected,review:c.expected==="defer",bucket:c.bucket,language:"mixed"}));
 const baseline= test.map(r=>{const b=assessComplaintDraft(r.text,artifact);return correct(r,b.state,b.state==="ready"?b.departments:[]);});
 if(Deno.env.get("PHASE_A_SYNTHETIC_DIAGNOSTICS")==="1"){
  const failed=rows.filter(r=>!r.correct);
  const seen=new Set<string>();
  for(const r of failed){
   const key=r.bucket+":"+r.language+":"+r.expected.join(",")+":"+r.departments.join(",")+":"+r.reason;
   if(seen.has(key))continue;seen.add(key);
   console.error("SYNTHETIC_ERROR "+JSON.stringify({id:r.id,bucket:r.bucket,language:r.language,expected:r.expected,review:r.review,actual:r.departments,state:r.state,reason:r.reason,confidence:r.confidence,units:r.units,text:test[r.id].text}));
  }
 }
 const overall=metric(rows);
 const selectiveRows=rows.map((r,i)=>{const d=applySelectiveGate(r,reliability);return {...r,...d,correct:correct(test[i],d.state,d.departments)};});
 const selective=metric(selectiveRows);
 console.log(JSON.stringify({scope:"V4 scoped ontology experiment, 36 training incident families, 12 disjoint validation families, previously inspected V44 test-family sample; not independent citizen labels",model:{families:model.familyCount,prototypes:model.prototypes.length,bytes:new TextEncoder().encode(JSON.stringify(model)).length},validation:trial,thresholds,reliability,overall,selective,baselineCorrect:baseline.filter(Boolean).length,byBucket:grouped("bucket"),byLanguage:grouped("language"),byConfidence:grouped("confidence"),challenge:metric(samples(challenge,thresholds)),stress:metric(samples(stress,thresholds)),rssBefore,rssAfter:Deno.memoryUsage().rss,gate:{exact95:overall.correct/overall.n>=.95,mandatoryReview99:overall.correctDefer/overall.requiredDefer>=.99,wrongReadyAtMost1Percent:overall.ready>0&&overall.wrongReady/overall.ready<=.01,nonRegression:overall.correct>=baseline.filter(Boolean).length,independentHumanLabels:false},rows},null,2));
}
