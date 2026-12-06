import fs from 'node:fs';
import crypto from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {buildPilot,auditNarratives} from './narratives.mjs';
import {evaluatePolicy} from '../../run007/run010-policy.mjs';
const rows=buildPilot(), errors=auditNarratives(rows);
if(errors.length)throw Error(JSON.stringify(errors));
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const out='run011-output';fs.mkdirSync(out,{recursive:true});
const counts=a=>a.reduce((m,r)=>(m[r.category]=(m[r.category]??0)+1,m),{});
const manifest={version:'Run011-pilot-v1',provenance:'AI-authored compositional pilot; not human gold',human_holdout_count:0,production_promotion:false,split_counts:{},category_counts:counts(rows),max_words:Math.max(...rows.map(r=>r.text.split(/\s+/).length)),min_words:Math.min(...rows.map(r=>r.text.split(/\s+/).length)),annotated_spans:rows.reduce((n,r)=>n+r.spans.length,0),relations:rows.reduce((n,r)=>n+r.relations.length,0),limitations:['split-specific clause banks and family IDs, not proof of semantic independence','repeated scenario motifs and compositional voices','human semantic review and independent human test data outstanding']};
for(const split of ['train','validation','regression']){
 const r=rows.filter(x=>x.split===split);
 const s=r.map(x=>JSON.stringify(x)).join('\n')+'\n';
 fs.writeFileSync(out+'/'+split+'.jsonl',s);
 manifest.split_counts[split]={count:r.length,sha256:sha(s),families:new Set(r.map(x=>x.family)).size,categories:counts(r)};
}
fs.writeFileSync(out+'/human-holdout.jsonl','');
fs.writeFileSync(out+'/manifest.json',JSON.stringify(manifest,null,2));
console.log('PILOT_MANIFEST',JSON.stringify(manifest));
const production=JSON.parse(fs.readFileSync('supabase/functions/submit-classified-complaint/v11_model.json','utf8'));
const regularized=JSON.parse(fs.readFileSync('run009-output/regularized.json','utf8'));
if(regularized.sha256_checksum!=='42193be4d8a4127408225adf6b6388ce810475499219bf9c6d32482882554a4a')throw Error('Run009 reference checksum mismatch');
const models=[['production',production,{}],['run009',regularized,{}],['run010',regularized,{clause:'strict',minProb:.65}]];
const test=rows.filter(r=>r.split==='regression');
const same=(a,b)=>a.slice().sort().join('+')===b.slice().sort().join('+');
function summarize(a){
 if(!a.length)return null;
 const n=a.length,rate=f=>a.filter(f).length/n,ms=a.map(r=>r.ms).sort((a,b)=>a-b);
 return {n,exact:rate(x=>same(x.predicted,x.expected)),correct_routing:rate(x=>x.needs_review?x.review:!x.review&&same(x.predicted,x.expected)),false_extra:rate(x=>x.predicted.some(d=>!x.expected.includes(d))),missed:rate(x=>x.expected.some(d=>!x.predicted.includes(d))),unsafe_auto:rate(x=>x.needs_review&&!x.review),mean_ms:ms.reduce((s,m)=>s+m,0)/n,p95_ms:ms[Math.min(n-1,Math.floor(n*.95))]};
}
const report={};
for(const [name,model,policy] of models){
 for(const r of test.slice(0,8))evaluatePolicy(r.text,model,policy);
 const cases=test.map(r=>{const t=performance.now();const p=evaluatePolicy(r.text,model,policy);return {...r,...p,ms:performance.now()-t};});
 const metrics={overall:summarize(cases),single:summarize(cases.filter(r=>r.expected.length===1&&!r.needs_review)),dual:summarize(cases.filter(r=>r.expected.length===2&&!r.needs_review)),causal:summarize(cases.filter(r=>r.category==='causal')),review:summarize(cases.filter(r=>r.needs_review)),by_category:Object.fromEntries([...new Set(cases.map(r=>r.category))].map(k=>[k,summarize(cases.filter(r=>r.category===k))]))};
 report[name]=metrics;
 fs.writeFileSync(out+'/'+name+'-cases.jsonl',cases.map(r=>JSON.stringify(r)).join('\n')+'\n');
 console.log('PILOT_BENCHMARK',name,JSON.stringify(metrics));
}
fs.writeFileSync(out+'/evaluation.json',JSON.stringify(report,null,2));
// Stratified text sample for later explicit annotation review; not a human approval record.
const sample=[];for(const split of ['train','validation','regression'])for(const category of Object.keys(counts(rows))){const pool=rows.filter(r=>r.split===split&&r.category===category);sample.push(...pool.slice(0,2));}
fs.writeFileSync(out+'/annotation-review-sample.jsonl',sample.map(r=>JSON.stringify(r)).join('\n')+'\n');
console.log('REVIEW_SAMPLE_COUNT',sample.length,'human_review_completed=false');
