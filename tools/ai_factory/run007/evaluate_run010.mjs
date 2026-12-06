import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { assessComplaintDraft } from '../../../supabase/functions/_shared/v11-engine.ts';
import { evaluatePolicy } from './run010-policy.mjs';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const rows=p=>fs.readFileSync(p,'utf8').trim().split('\n').map(JSON.parse);
const base=read('supabase/functions/submit-classified-complaint/v11_model.json');
const reference=read('run009-output/reference_run007.json');
const same=(a,b)=>JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
function run(model, data, policy={}){
 const cases=data.map(r=>{
  const start=performance.now();
  const {predicted,review}=evaluatePolicy(r.text,model,policy);
  return {r,predicted,auto:review?[]:predicted,review,ms:performance.now()-start};
 });
 function stats(slice){
  const n=slice.length;
  if(!n)return null;
  const ratio=fn=>slice.filter(fn).length/n;
  return {n,exact:ratio(c=>same(c.predicted,c.r.expected)),correct_decision:ratio(c=>c.r.needs_review?c.review:!c.review&&same(c.auto,c.r.expected)),false_extra:ratio(c=>c.predicted.some(d=>!c.r.expected.includes(d))),missed:ratio(c=>c.r.expected.some(d=>!c.predicted.includes(d))),review_rate:ratio(c=>c.review),unsafe_auto:ratio(c=>c.r.needs_review&&!c.review),mean_ms:slice.reduce((s,c)=>s+c.ms,0)/n,p95_ms:[...slice].map(c=>c.ms).sort((a,b)=>a-b)[Math.min(n-1,Math.floor(.95*n))]};
 }
 const labels=base.departments.map(d=>{
  let tp=0,fp=0,fn=0;
  for(const c of cases){const a=c.predicted.includes(d),b=c.r.expected.includes(d);if(a&&b)tp++;else if(a)fp++;else if(b)fn++;}
  return {department:d,f1:2*tp/Math.max(1,2*tp+fp+fn),tp,fp,fn};
 });
 return {overall:stats(cases),single:stats(cases.filter(c=>c.r.expected.length===1&&!c.r.needs_review)),dual:stats(cases.filter(c=>c.r.expected.length===2&&!c.r.needs_review)),causal:stats(cases.filter(c=>/causal|consequence|test_L3/i.test(c.r.category))),review:stats(cases.filter(c=>c.r.needs_review)),macro_f1:labels.reduce((s,x)=>s+x.f1,0)/labels.length,labels,pairs:Object.fromEntries([...new Set(cases.filter(c=>c.r.expected.length===2).map(c=>[...c.r.expected].sort().join('+')))].map(k=>[k,stats(cases.filter(c=>same(c.r.expected,k.split('+'))))]))};
}


const selection=rows('run009-output/selection.jsonl');
const regularized=read('run009-output/regularized.json');
if(regularized.sha256_checksum!=='42193be4d8a4127408225adf6b6388ce810475499219bf9c6d32482882554a4a')throw Error('Run009 reference hash mismatch');
// Independently written AI-authored policy validation clauses, not historical test data.
const clauses={
 kmc:['gali ki pakki satah jagah jagah se ukhar gai','sadak ke beech gehra garha ban gaya','pul ke paidal rastay ki railing tuti hui hai','street lights musalsal bujhi hui hain'],
 kwsc:['municipal nalon se supply nahi milti','sewer ka main dhakkan toot ke andar gir gaya','peenay ke pani mein gandagi mil rahi hai','paani ki main pipeline se risao ho raha hai'],
 kelectric:['bijlee ka khamba jhuk kar taaron par latka hai','supply ka voltage nihayat kam rehta hai','electric feeder roz trip kar raha hai','poore block ki bijli band pari hai'],
 ssgc:['sui gas ki supply raat se band pari hai','gas wali pipe se boo nikalti rehti hai','gas ka dabaao itna kam hai ke chulha nahi jalta','gas meter ke qareeb risao maloom hota hai'],
 sswmb:['gali ke kone se koora kai roz se nahi uthaya','waste ki gaari is haftay bilkul nahi aayi','kachray ke dher se dhuaan uth raha hai','bhari hui dustbin ka kachra bahar gir gaya'],
 sbca:['bina manzoori imarat ki ek aur manzil ban rahi hai','building ka pillar daraar ke sath jhuk raha hai','seal lagi imarat mein dobara tameer shuru hai','plaza ki chhat ka concrete gir raha hai']
};
const ds=Object.keys(clauses), extra=[];
const make=(text,expected,needs_review,category)=>({text,expected,needs_review,category});
for(let a=0;a<ds.length;a++)for(let b=a+1;b<ds.length;b++){
 const d=ds[a],e=ds[b];
 extra.push(make(clauses[d][(a+b)%4]+' aur '+clauses[e][(a+2*b)%4],[d,e],false,'policy_dual'));
 extra.push(make(clauses[e][(a+b+1)%4]+'; iske ilawa '+clauses[d][(a+b+2)%4],[d,e],false,'policy_dual'));
 for(let c=b+1;c<ds.length;c++){
  const f=ds[c];
  extra.push(make([clauses[d][c%4],clauses[e][a%4],clauses[f][b%4]].join(' aur '),[d,e,f],true,'policy_three'));
  extra.push(make([clauses[f][a%4],clauses[d][b%4],clauses[e][c%4]].join('; '),[d,e,f],true,'policy_three'));
 }
}
for(const t of ['bijli band rehne ki wajah se ghar ka pump nahi chalta','poore block ki bijli gayab hai isliye ghar ki tanki nahi bhar rahi','feeder trip hota hai jis ki wajah se motor band ho jati hai','voltage kam rehta hai is ki wajah se ghar ka water pump ruk jata hai'])extra.push(make(t,['kelectric'],false,'policy_causal'));
for(const t of ['sewer overflow ki wajah se sadak par pani jama hai','paani ki main pipeline phat gai jis se traffic ruk gaya','gutter ka ganda pani beh raha hai isliye road geeli rehti hai','manhole ubal raha hai jis ki wajah se gariyan phans rahi hain'])extra.push(make(t,['kwsc'],false,'policy_causal'));
for(const t of ['bijli ka masla hai ya pani ka abhi maloom nahi','service mein kharabi ki khabar hai tafseel abhi nahi mili','kis cheez ki supply band hai mujhe yaqeen nahi','sirf suna hai kuch kharab hai jagah ka pata nahi'])extra.push(make(t,[],true,'policy_ambiguous'));
const norm=t=>t.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}_]+/gu,' ').trim();
const blocked=new Set(['train','historical','fresh','safety','selection'].flatMap(n=>rows('run009-output/'+n+'.jsonl').map(r=>norm(r.text))));
const policyVal=extra.filter(r=>{const k=norm(r.text);if(blocked.has(k))return false;blocked.add(k);return true;});
fs.writeFileSync('run009-output/run010-policy-validation.jsonl',policyVal.map(r=>JSON.stringify(r)).join('\n')+'\n');
const val=selection.concat(policyVal);
const configs=[
 {name:'run009_reference'},
 {name:'causal_only',causal:true},
 {name:'clause_strict',clause:'strict',minProb:0.65},
 {name:'clause_broad',clause:'broad',minProb:0.75},
 {name:'hybrid_strict',clause:'strict',minProb:0.65,causal:true},
 {name:'hybrid_broad',clause:'broad',minProb:0.75,causal:true},
 {name:'hybrid_review',clause:'broad',minProb:0.75,causal:true,holdAdded:true},
 {name:'hybrid_review_third',clause:'broad',minProb:0.75,causal:true,holdAdded:true,third:0.45},
 {name:'guard_third',third:0.45}
];
const report=[];
for(const config of configs){
 const m=run(regularized,val,config);
 const p=run(regularized,policyVal,config);
 const good=(m.single.correct_decision*m.single.n+m.dual.correct_decision*m.dual.n)/(m.single.n+m.dual.n);
 const safety=m.review.correct_decision;
 const causal=p.causal?.exact??0;
 const score=.35*good+.20*m.overall.exact+.25*safety+.10*causal+.10*p.review.correct_decision;
 report.push({config,score,good,safety,causal,metrics:m,policy_metrics:p});
 console.log('VALIDATION',JSON.stringify({config:config.name,score,good,safety,causal,exact:m.overall.exact,policy_review:p.review.correct_decision}));
}
const ref=report[0];
const eligible=report.filter(r=>r.good>=ref.good-.01&&r.safety>=ref.safety&&r.causal>=ref.causal&&r.metrics.overall.exact>=ref.metrics.overall.exact-.005);
eligible.sort((a,b)=>b.score-a.score);
const winner=eligible[0]||ref;
console.log('SELECTED',JSON.stringify({config:winner.config,score:winner.score}));
const out={selection:report,chosen:winner.config,sets:{},production_promotion:false,limitations:'Repeated historical regression, AI-authored validation, experimental wrapper not integrated into production.'};
for(const name of ['historical','fresh','safety']){
 const data=rows('run009-output/'+name+'.jsonl');
 out.sets[name]={production:run(base,data),run007:run(reference,data),run009:run(regularized,data),run010:run(regularized,data,winner.config)};
 console.log('BENCHMARK',name,JSON.stringify(Object.fromEntries(Object.entries(out.sets[name]).map(([k,m])=>[k,{overall:m.overall,single:m.single,dual:m.dual,causal:m.causal,review:m.review,macro_f1:m.macro_f1}]))));
}
fs.writeFileSync('run009-output/run010-evaluation.json',JSON.stringify(out,null,2));
fs.writeFileSync('run009-output/run010-selected-policy.json',JSON.stringify(winner.config,null,2));
