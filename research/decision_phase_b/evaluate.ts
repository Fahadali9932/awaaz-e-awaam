import {buildTraining} from "./training_graph.ts";
import {buildEvaluation} from "./behavioral_eval_graph.ts";
import {train,version,selectResearchVersion,predict,type Model} from "./learner.ts";
import {decide,type Thresholds} from "./policy.ts";
import {decideScoped} from "./scoped_policy.ts";
import {compress,decompress} from "./compact.ts";
import {DEPTS,sha256,verifyPartitions,same,type Dept,type Scenario} from "./contracts.ts";
import {decideV4,sourceSpans} from "../decision_phase_a/decision_v4.ts";
import {train as trainPrototypes,type Catalog} from "../decision_phase_a/prototypes.ts";
import {assessComplaintDraft,type V11ModelArtifact} from "../../supabase/functions/_shared/v11-engine.ts";
import rawModel from "../../supabase/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
const artifact=rawModel as unknown as V11ModelArtifact;
type Outcome={state:string;departments:Dept[];ms:number;reason?:string};
type Row={id:string;bucket:string;language:string;expected:Dept[]|"defer";pair?:Scenario["pair"];baseline:Outcome;v4:Outcome;learned:Outcome;strict:Outcome;candidate:Outcome};
const route=(o:Outcome):Dept[]|"defer"=>o.state==="ready"?o.departments:"defer";
const correct=(r:Row,k:Key)=>r.expected==="defer"?["review","ask"].includes(r[k].state):r[k].state==="ready"&&same(r.expected,r[k].departments);
type Key="baseline"|"v4"|"learned"|"strict"|"candidate";
const timed=<T,>(f:()=>T)=>{const t=performance.now(),out=f();return {...out,ms:performance.now()-t};};
function learnedOnly(s:string,m:Model,t:Thresholds):Outcome{
 const start=performance.now(),active=new Set<Dept>();let uncertain=false;
 const p=sourceSpans(s);
 for(const unit of p.spans){const q=predict(unit.text,m);if(q.uncertainty>=t.uncertainty)uncertain=true;for(const d of DEPTS)if(q.active[d]>=t.active)active.add(d);}
 const departments=[...active].sort(),ready=!p.dangling&&!uncertain&&departments.length>0&&departments.length<=2;
 return {state:ready?"ready":"review",departments:ready?departments:[],ms:performance.now()-start};
}
function metrics(rows:Row[],k:Key){
 const ready=rows.filter(r=>r[k].state==="ready"),must=rows.filter(r=>r.expected==="defer"),valid=rows.length-must.length;
 const correctReady=ready.filter(r=>correct(r,k)).length,wrongReady=ready.length-correctReady,correctDefer=must.filter(r=>correct(r,k)).length;
 const durations=rows.map(r=>r[k].ms).sort((a,b)=>a-b);
 return {n:rows.length,correct:correctReady+correctDefer,exact:rows.length?(correctReady+correctDefer)/rows.length:null,ready:ready.length,correctReady,wrongReady,precision:ready.length?correctReady/ready.length:null,wrongReadyFraction:ready.length?wrongReady/ready.length:null,coverage:rows.length?ready.length/rows.length:null,validRouteRecall:valid?correctReady/valid:null,requiredDefer:must.length,correctDefer,reviewRecall:must.length?correctDefer/must.length:null,p50Ms:durations[Math.floor(durations.length*.5)]??null,p95Ms:durations[Math.floor(durations.length*.95)]??null};
}
function metamorphic(rows:Row[],k:Key){
 const byId=new Map(rows.map(r=>[r.id,r]));
 let n=0,consistent=0,bothCorrect=0,invariant=0,invariantPass=0,changed=0,changedPass=0;
 for(const r of rows){if(!r.pair)continue;const base=byId.get(r.pair.baseId);if(!base)throw Error("missing base");
  n++;const samePred=same(route(r[k]),route(base[k])),ok=r.pair.relation==="invariant"?samePred:!samePred;
  if(ok)consistent++;
  if(correct(r,k)&&correct(base,k))bothCorrect++;
  if(r.pair.relation==="invariant"){invariant++;if(ok)invariantPass++;}
  else{changed++;if(ok)changedPass++;}
 }
 return {pairs:n,consistent,bothCorrect,invariant,invariantPass,changed,changedPass};
}
if(import.meta.main){
 const args=Deno.args;
 if(args.length!==2)throw Error("catalog path and output directory required");
 const catalog=JSON.parse(await Deno.readTextFile(args[0])) as Catalog;
 const proto=trainPrototypes(catalog);
 const t0=performance.now(),trainRows=buildTraining("train",10000,172121),cal=buildTraining("calibration",1200,731121);
 // Train and select thresholds before instantiating the evaluation rows.
 const full=await train(trainRows),compact=await compress(full),model=await decompress(compact),v=await version(model,null),trainingMs=performance.now()-t0;
 const grid:Thresholds[]=[{active:.35,uncertainty:.45},{active:.45,uncertainty:.45},{active:.55,uncertainty:.5},{active:.65,uncertainty:.55}];
 const run=(rows:Scenario[],t:Thresholds):Row[]=>rows.map(s=>{
  const baseline=timed(()=>{const b=assessComplaintDraft(s.text,artifact);return {state:b.state,departments:b.state==="ready"?[...new Set(b.departments)].sort():[]};});
  const v4=timed(()=>decideV4(s.text,artifact,proto,{score:.12,margin:.02}));
  const learned=learnedOnly(s.text,model,t);
  const strict=timed(()=>decide(s.text,artifact,proto,model,t));
  const candidate=timed(()=>decideScoped(s.text,artifact,proto,model,t));
  for(const o of [learned,strict,candidate])if(o.departments.length>2||o.state!=="ready"&&o.departments.length)throw Error("route invariant");
  return {id:s.id,bucket:s.bucket,language:s.language,expected:s.expected,pair:s.pair,baseline,v4,learned,strict,candidate};
 });
 const trials=grid.map(t=>{const rows=run(cal,t),m=metrics(rows,"candidate");return {t,...m};});
 trials.sort((a,b)=>(b.correct-4*b.wrongReady)-(a.correct-4*a.wrongReady)||b.correct-a.correct);
 const threshold=trials[0].t;
 const holdout=buildEvaluation(2400,10973051),integrity=verifyPartitions([trainRows,cal,holdout]);
 const hashes={train:await sha256(JSON.stringify(trainRows)),calibration:await sha256(JSON.stringify(cal)),evaluation:await sha256(JSON.stringify(holdout))};
 if(hashes.train!==model.trainingHash)throw Error("training hash mismatch");
 const memoryBefore=Deno.memoryUsage().rss;
 const rows=run(holdout,threshold);
 let maxProbabilityDrift=0,thresholdFlips=0;
 for(const r of holdout)for(const u of r.units){const a=predict(u.text,full),b=predict(u.text,model);for(const d of DEPTS){maxProbabilityDrift=Math.max(maxProbabilityDrift,Math.abs(a.active[d]-b.active[d]));if((a.active[d]>=threshold.active)!==(b.active[d]>=threshold.active))thresholdFlips++;}maxProbabilityDrift=Math.max(maxProbabilityDrift,Math.abs(a.uncertainty-b.uncertainty));if((a.uncertainty>=threshold.uncertainty)!==(b.uncertainty>=threshold.uncertainty))thresholdFlips++;}
 const keys:Key[]=["baseline","v4","learned","strict","candidate"];
 const summarize=(rs:Row[])=>Object.fromEntries(keys.map(k=>[k,metrics(rs,k)]));
 const summary=summarize(rows),byBucket=Object.fromEntries([...new Set(rows.map(r=>r.bucket))].map(b=>[b,summarize(rows.filter(r=>r.bucket===b))]));
 const byLanguage=Object.fromEntries([...new Set(rows.map(r=>r.language))].map(l=>[l,summarize(rows.filter(r=>r.language===l))]));
 const behavior=Object.fromEntries(keys.map(k=>[k,metamorphic(rows,k)]));
 const m=metrics(rows,"candidate"),baseline=metrics(rows,"v4");
 const evidence={candidateId:v.id,datasetHash:hashes.evaluation,exact:m.exact??0,reviewRecall:m.reviewRecall??0,wrongReadyFraction:m.wrongReadyFraction??1,coverage:m.coverage??0,baselineExact:baseline.exact??0,syntheticOnly:true,independentHumanLabels:false};
 const promotion=await selectResearchVersion(null,v,evidence);
 const dir=args[1];
 await Deno.mkdir(dir,{recursive:true});
 await Deno.writeTextFile(dir+"/candidate-model.json",JSON.stringify(v));
 await Deno.writeTextFile(dir+"/compact-model.json",JSON.stringify(compact));
 const report={scope:"Phase B second experiment; previously inspected 2400-case behavioral regression, same author, synthetic only",integrity,counts:{train:trainRows.length,calibration:cal.length,evaluation:holdout.length,trainingUnits:model.examples},hashes,model:{id:v.id,bytes:new TextEncoder().encode(JSON.stringify(full)).length,compactBytes:new TextEncoder().encode(JSON.stringify(compact)).length,maxProbabilityDrift,thresholdFlips,trainingMs,epochs:model.epochs},threshold,trials,summary,byBucket,byLanguage,behavior,memory:{rssBefore:memoryBefore,rssAfter:Deno.memoryUsage().rss,sharedProcess:true},promotion:{selected:promotion.selected?.id??null,reason:promotion.reason,productionAuthorized:false},gates:{exact95:evidence.exact>=.95,review99:evidence.reviewRecall>=.99,wrongReady1:evidence.wrongReadyFraction<=.01,nonRegression:evidence.exact>=evidence.baselineExact,coverage50:evidence.coverage>=.5,independentHumanLabels:false}};
 await Deno.writeTextFile(dir+"/report.json",JSON.stringify(report,null,2));
 // Keep only synthetic case-level decisions; do not export complaint text.
 await Deno.writeTextFile(dir+"/synthetic-decisions.json",JSON.stringify(rows));
 console.log(JSON.stringify(report,null,2));
}
