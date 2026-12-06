import fs from 'node:fs';
import crypto from 'node:crypto';
import {normalize,auditSplit,compareSplits} from '../../run013/diagnostics.mjs';
import {evaluatePolicy} from '../../../run007/run010-policy.mjs';
const D={e:'kelectric',r:'kmc',w:'kwsc',g:'ssgc',s:'sswmb',b:'sbca'},ds=Object.keys(D);
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),rows=p=>fs.readFileSync(p,'utf8').split(/\r?\n/).filter(s=>s.trim()).map(JSON.parse);
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const out='breakpattern-output';fs.mkdirSync(out,{recursive:true});
const files=['direct.txt','direct-extra.txt'];
const a=files.flatMap(n=>fs.readFileSync(new URL('./'+n,import.meta.url),'utf8').split(/\r?\n/).filter(s=>s.trim()&&!s.startsWith('#'))).map((line,i)=>{
 const [category,codes,review,text,...rest]=line.split('|');
 if(!category||!['0','1'].includes(review)||!text||rest.length)throw Error('bad row '+i);
 const expected=codes==='-'?[]:codes.split(',').map(d=>D[d]).sort();
 if(expected.some(d=>!d)||new Set(expected).size!==expected.length)throw Error('bad labels '+i);
 return {id:'bp-'+String(i+1).padStart(3,'0'),text,expected,needs_review:review==='1',category,family:'bp-direct-'+i,provenance:'ai-authored-direct-unstructured',style:'direct'};
});
const old=['train','calibration','test'].flatMap(n=>rows('frozen/long/long10k-input/'+n+'.jsonl'));
const prior=[...old,...rows('frozen/challenge/challenge.jsonl'),...rows('frozen/targeted/targeted-input/fresh.jsonl'),...['train','validation','calibration','safety'].flatMap(n=>rows('frozen/stage2/'+n+'.jsonl')),...['train','selection','historical','fresh','safety'].flatMap(n=>rows('frozen/run010/'+n+'.jsonl'))];
const seen=new Set(prior.map(r=>normalize(r.text)));
const hold=read('tools/ai_factory/arif/master-program/stage2/holdout-commitment.json'),packed=Buffer.from(hold.fingerprints_base64,'base64');
const fps=new Set(Array.from({length:packed.length/8},(_,i)=>packed.subarray(i*8,i*8+8).toString('hex')));
if(packed.length!==4800||fps.size!==600||sha([...fps].join('\n'))!==hold.hash_manifest_sha256)throw Error('sealed commitment mismatch');
const fp=t=>sha(hold.fingerprint_salt+'|'+t.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}_]+/gu,' ').trim()).slice(0,16);
for(const r of a){
 if(seen.has(normalize(r.text))||fps.has(fp(r.text)))throw Error('exact overlap '+r.id);
 seen.add(normalize(r.text));
}
const audit=auditSplit(a),overlap=compareSplits(prior,a);
if(audit.invalid||audit.duplicate_rows||audit.conflicting_groups||audit.pii_like||audit.over_limit||audit.review_contract_violations||overlap.exact_overlap||overlap.family_overlap||overlap.label_conflicts)throw Error('integrity '+JSON.stringify({audit,overlap}));
const model=read('frozen/run010/regularized.json'),policy=read('frozen/run010/run010-selected-policy.json');
if(model.sha256_checksum!=='42193be4d8a4127408225adf6b6388ce810475499219bf9c6d32482882554a4a'||policy.name!=='clause_strict'||policy.minProb!==.65)throw Error('baseline mismatch');
const preds=a.map(r=>{const p=evaluatePolicy(r.text,model,policy);return {id:r.id,predicted:p.predicted,review:p.review,valid:true};});
fs.writeFileSync(out+'/direct.jsonl',a.map(r=>JSON.stringify(r)).join('\n')+'\n');
fs.writeFileSync(out+'/run010.jsonl',preds.map(r=>JSON.stringify(r)).join('\n')+'\n');
const manifest={n:a.length,counts:Object.fromEntries([...new Set(a.map(r=>r.category))].map(c=>[c,a.filter(r=>r.category===c).length])),lengths:audit.lengths,profanity_count:a.filter(r=>/\b(madarchod|maderchod|bhenchod|bc|haramkhor\w*|haramzad\w*|chutiya|saale|saala)\b/i.test(r.text)).length,pairs:[...new Set(a.filter(r=>r.category==='dual').map(r=>r.expected.join('+')))].sort(),review:a.filter(r=>r.needs_review).length,near_prior:overlap.near_duplicate,exact_prior:overlap.exact_overlap,sha256:sha(fs.readFileSync(out+'/direct.jsonl')),limitations:'Directly AI-authored, no combinatorial template expansion, not real human data. Explicit utility ownership in many rows, bounded lexical overlap check, not an exhaustive or blind benchmark.'};
fs.writeFileSync(out+'/manifest.json',JSON.stringify(manifest,null,2)+'\n');console.log('BREAK_PREP '+JSON.stringify(manifest));
