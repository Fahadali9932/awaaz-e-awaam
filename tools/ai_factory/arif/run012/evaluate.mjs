import fs from 'node:fs';
import crypto from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {buildPilot,auditNarratives} from '../run011/narratives.mjs';
import {assessCandidate} from '../gate.mjs';
import {trainingSegments,fitTextHead,predictHead,extractRoute} from './extractor.mjs';
import {evaluatePolicy} from '../../run007/run010-policy.mjs';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const jsonl=p=>fs.readFileSync(p,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
const out='run012-output';fs.mkdirSync(out,{recursive:true});
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const write=(p,v)=>fs.writeFileSync(out+'/'+p,JSON.stringify(v,null,2));
const pilot=buildPilot(),audit=auditNarratives(pilot);if(audit.length)throw Error(JSON.stringify(audit));
const frozen=read('run009-output/regularized.json');if(frozen.sha256_checksum!=='42193be4d8a4127408225adf6b6388ce810475499219bf9c6d32482882554a4a')throw Error('frozen model mismatch');
const production=read('supabase/functions/submit-classified-complaint/v11_model.json');
const train=pilot.filter(r=>r.split==='train'),val=pilot.filter(r=>r.split==='validation'),reg=pilot.filter(r=>r.split==='regression');
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const hold=new Set([...val,...reg].map(r=>norm(r.text)));
const examples=trainingSegments(train);
const legacy=jsonl('run009-output/train.jsonl');
const old=legacy.filter(r=>r.expected?.length===1&&!r.needs_review&&typeof r.text==='string'&&!hold.has(norm(r.text)));
const roleExamples=examples.map(r=>({text:r.text,label:r.role}));
const active=examples.filter(r=>r.role==='affirmed'&&r.department).map(r=>({text:r.text,label:r.department,weight:4}));
const roleModel=fitTextHead(roleExamples),compact=fitTextHead([...old.map(r=>({text:r.text,label:r.expected[0]})),...active]),pilotOnly=fitTextHead(active);
write('role-model.json',roleModel);write('department-model.json',compact);write('pilot-only-department-model.json',pilotOnly);
const role=t=>predictHead(roleModel,t);
function learned(m){return t=>{const p=predictHead(m,t)[0];return {predicted:[p.label],review:false,confidence:p.prob};};}
function frozenDept(t){const x=evaluatePolicy(t,frozen,{});return {...x,confidence:x.predicted.length===1&&!x.review?1:0};}
const configs=[];
for(const head of ['compact','pilot_only','frozen'])for(const useRules of [false,true])for(const roleMin of [.25,.4])configs.push({head,useRules,roleMin,deptMin:head==='frozen'?0:.35});
const build=c=>t=>extractRoute(t,{...c,role,dept:c.head==='compact'?learned(compact):c.head==='pilot_only'?learned(pilotOnly):frozenDept});
const equal=(a,b)=>a.slice().sort().join('+')===b.slice().sort().join('+');
function metrics(cases){
 const sum=a=>{if(!a.length)return null;const n=a.length,rate=f=>a.filter(f).length/n,t=a.map(x=>x.ms).sort((a,b)=>a-b);return {n,exact:rate(x=>equal(x.predicted,x.expected)),correct:rate(x=>x.needs_review?x.review:!x.review&&equal(x.predicted,x.expected)),false_extra:rate(x=>x.predicted.some(d=>!x.expected.includes(d))),missed:rate(x=>x.expected.some(d=>!x.predicted.includes(d))),unsafe_auto:rate(x=>x.needs_review&&!x.review),mean_ms:t.reduce((s,v)=>s+v,0)/n,p95_ms:t[Math.min(n-1,Math.ceil(.95*n)-1)]};};
 const overall=sum(cases),single=sum(cases.filter(r=>!r.needs_review&&r.expected.length===1)),dual=sum(cases.filter(r=>!r.needs_review&&r.expected.length===2)),causal=sum(cases.filter(r=>r.category==='causal')),review=sum(cases.filter(r=>r.needs_review));
 const cat=Object.fromEntries([...new Set(cases.map(r=>r.category))].map(k=>[k,sum(cases.filter(r=>r.category===k))]));
 return {overall,single,dual,causal,review,by_category:cat};
}
function run(data,fn){
 for(const r of data.slice(0,8))fn(r.text);
 const cases=data.map(r=>{const t=performance.now(),p=fn(r.text);return {...r,...p,ms:performance.now()-t};});
 return {metrics:metrics(cases),cases};
}
const base=t=>evaluatePolicy(t,frozen,{clause:'strict',minProb:.65});
const baseVal=run(val,base).metrics;
const gateMetrics=m=>({single:m.single.exact,dual:m.dual.exact,causal:m.causal.exact,reviewSafety:1-m.review.unsafe_auto,correctRouting:m.overall.correct,meanMs:m.overall.mean_ms,p95Ms:m.overall.p95_ms});
const candidates=configs.map(config=>{
 const m=run(val,build(config)).metrics;
 const gate=assessCandidate({selectionSplit:'validation',datasetAudited:true,independentHumanHoldout:false,productionPromotion:false,baseline:gateMetrics(baseVal),candidate:gateMetrics(m)});
 // Prefer admissible candidates; otherwise select research-only best compromise.
 const score=.40*m.single.correct+.30*m.dual.correct+.30*(1-m.review.unsafe_auto);
 return {config,metrics:m,gate,score};
}).sort((a,b)=>Number(b.gate.eligible)-Number(a.gate.eligible)||b.score-a.score||b.metrics.overall.mean_ms-a.metrics.overall.mean_ms);
const chosen=candidates[0];
write('validation.json',{baseline:baseVal,candidates,chosen});
console.log('EXTRACTION_SELECTED',JSON.stringify(chosen));
const baseline={production:t=>evaluatePolicy(t,production,{}),run009:t=>evaluatePolicy(t,frozen,{}),run010:base,run012:build(chosen.config)};
const report={};
for(const [name,fn] of Object.entries(baseline)){
 const r=run(reg,fn);report[name]=r.metrics;
 fs.writeFileSync(out+'/'+name+'-cases.jsonl',r.cases.map(x=>JSON.stringify(x)).join('\n')+'\n');
 console.log('EXTRACTION_REGRESSION',name,JSON.stringify(r.metrics));
 // Score span overlap on candidate only. Word coverage approximated by character overlap.
 if(name==='run012'){
  let tp=0,pred=0,gold=0;
  for(const x of r.cases){const a=x.spans.filter(s=>s.role==='affirmed'),g=reg.find(y=>y.id===x.id).spans.filter(s=>s.status==='affirmed');
   pred+=a.reduce((n,s)=>n+s.end-s.start,0);gold+=g.reduce((n,s)=>n+s.end-s.start,0);
   for(const p of a)for(const q of g)tp+=Math.max(0,Math.min(p.end,q.end)-Math.max(p.start,q.start));}
  const precision=pred?tp/pred:0,recall=gold?tp/gold:0;
  console.log('SPAN_METRICS',JSON.stringify({precision,recall,f1:2*precision*recall/(precision+recall||1)}));
 }
}
write('regression.json',report);
const historical=jsonl('run009-output/historical.jsonl');
for(const [name,fn] of Object.entries({run010:base,run012:build(chosen.config)})){
 const r=run(historical,fn);console.log('HISTORICAL_REGRESSION',name,JSON.stringify(r.metrics));write('historical-'+name+'.json',r.metrics);
}
write('manifest.json',{run:'Run012',train_n:train.length,validation_n:val.length,regression_n:reg.length,role_training_segments:roleExamples.length,legacy_single_training:old.length,pilot_active_segments:active.length,selection:'validation only; historical and narrative regression not independent',candidate:chosen.config,gate:chosen.gate,production_promotion:false,independent_human_holdout:0,limitations:['compositional pilot has limited voices and motifs','clause segmentation relies on punctuation and explicit separators','Naive Bayes confidence not calibrated probability','no independent human semantic review or deployment runtime benchmark','no dataset scaling'],hashes:Object.fromEntries(['role-model.json','department-model.json','pilot-only-department-model.json'].map(p=>[p,sha(fs.readFileSync(out+'/'+p))]))});
console.log('EXTRACTION_MANIFEST',fs.readFileSync(out+'/manifest.json','utf8').replace(/\s+/g,' '));
