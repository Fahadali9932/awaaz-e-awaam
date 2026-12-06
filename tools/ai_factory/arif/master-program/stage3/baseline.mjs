import fs from 'node:fs';
import crypto from 'node:crypto';
import {evaluatePolicy} from '../../../run007/run010-policy.mjs';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const rows=p=>fs.readFileSync(p,'utf8').split(/\r?\n/).filter(s=>s.trim()).map(JSON.parse);
const gate=read('frozen/stage2/gate.json');
if(!gate.eligible||!gate.stage3_authorized||JSON.stringify(gate.counts)!==JSON.stringify({train:600,validation:200,calibration:200,holdout:600,safety:200}))throw Error('stage2 gate not satisfied');
const train=rows('frozen/stage2/train.jsonl'),val=rows('frozen/stage2/validation.jsonl');
if(train.length!==600||val.length!==200||train.some(x=>x.split!=='train')||val.some(x=>x.split!=='validation'))throw Error('unexpected splits');
const model=read('frozen/run010/regularized.json'),policy=read('frozen/run010/run010-selected-policy.json');
if(model.sha256_checksum!=='42193be4d8a4127408225adf6b6388ce810475499219bf9c6d32482882554a4a'||policy.name!=='clause_strict'||policy.minProb!==.65)throw Error('baseline mismatch');
const sha=t=>crypto.createHash('sha256').update(t).digest('hex');
function select(a,n,allReview=false){
 const g=new Map(),b=allReview?a.filter(r=>r.needs_review):[];
 for(const r of a.filter(r=>!allReview||!r.needs_review)){const k=r.category+'|'+r.expected.length;if(!g.has(k))g.set(k,[]);g.get(k).push(r);}
 for(const v of g.values())v.sort((a,b)=>sha(a.id).localeCompare(sha(b.id)));
 const keys=[...g.keys()].sort();
 while(b.length<n&&keys.some(k=>g.get(k).length))for(const k of keys){if(b.length<n&&g.get(k).length)b.push(g.get(k).shift());}
 return b;
}
const longest=[...train].sort((a,b)=>b.text.length-a.text.length).slice(0,2);
const pre=[...longest,...select(train.filter(r=>!longest.some(x=>x.id===r.id)),10)];
const pilot=select(val,120,true);
const out='stage3-input';fs.mkdirSync(out,{recursive:true});
for(const [name,a] of Object.entries({preflight:pre,pilot,validation:val,train}))fs.writeFileSync(out+'/'+name+'.jsonl',a.map(r=>JSON.stringify(r)).join('\n')+'\n');
const p=val.map(r=>{const x=evaluatePolicy(r.text,model,policy);return {id:r.id,predicted:x.predicted,review:x.review,valid:true};});
fs.writeFileSync(out+'/baseline.json',JSON.stringify(p));
console.log('STAGE3_SPLITS',JSON.stringify({preflight:pre.length,pilot:pilot.length,full:val.length,review:pilot.filter(x=>x.needs_review).length,pilot_sha256:sha(pilot.map(x=>x.id).join('\n'))}));
