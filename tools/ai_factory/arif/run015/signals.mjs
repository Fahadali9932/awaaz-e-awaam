import fs from 'node:fs';
import crypto from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {evaluatePolicy} from '../../run007/run010-policy.mjs';
import {applyV30_1RoutingGuard} from '../../run007/v30_1-routing-guard.ts';
import {predictHead,extractRoute} from '../run012/extractor.mjs';
const D=['kelectric','kmc','kwsc','sbca','ssgc','sswmb'];
const sets=[...D.map(d=>[d]),...D.flatMap((d,i)=>D.slice(i+1).map(e=>[d,e]))];
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const rows=p=>fs.readFileSync(p,'utf8').split(/\r?\n/).filter(x=>x.trim()).map(JSON.parse);
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const manifest=read('frozen/run014/data-manifest.json'),current=read('stage2-data/manifest.json');
for(const [n,h] of Object.entries(manifest.hashes)){
 if(current.hashes[n]!==h||sha(fs.readFileSync('stage2-data/'+n+'.jsonl'))!==h)throw Error('Run014 dataset hash mismatch '+n);
}
const r10=read('frozen/run010/regularized.json'),policy=read('frozen/run010/run010-selected-policy.json');
if(r10.sha256_checksum!=='42193be4d8a4127408225adf6b6388ce810475499219bf9c6d32482882554a4a'||policy.name!=='clause_strict'||policy.minProb!==.65)throw Error('Run010 artifact mismatch');
const manifest12=read('frozen/run012/manifest.json');
for(const [n,h] of Object.entries(manifest12.hashes))if(sha(fs.readFileSync('frozen/run012/'+n))!==h)throw Error('Run012 artifact mismatch '+n);
const role=read('frozen/run012/role-model.json'),dept=read('frozen/run012/department-model.json');
const cfg=manifest12.candidate;if(cfg.head!=='compact')throw Error('unexpected Run012 config');
const mode=process.argv[2];if(!['validation','regression'].includes(mode))throw Error('mode must be validation or regression');
const out='run015-signals';fs.mkdirSync(out,{recursive:true});
for(const n of Object.keys(manifest.hashes).filter(n=>n.startsWith(mode+'_'))){
 const data=rows('stage2-data/'+n+'.jsonl');
 const encode=p=>D.map(d=>p.predicted.includes(d));
 function calc(text){
  let t=performance.now();const legacy=evaluatePolicy(text,r10,policy);const legacy_ms=performance.now()-t;
  t=performance.now();const extract=extractRoute(text,{...cfg,role:s=>predictHead(role,s),dept:s=>{const p=predictHead(dept,s)[0];return {predicted:[p.label],review:false,confidence:p.prob};}});const extract_ms=performance.now()-t;
  t=performance.now();const guards=sets.map(s=>applyV30_1RoutingGuard(text,s).hold);const guard_all_ms=performance.now()-t;
  return {legacy:encode(legacy),legacy_review:legacy.review,extract:encode(extract),extract_review:extract.review,guards,legacy_ms,extract_ms,guard_all_ms};
 }
 for(const r of data.slice(0,8))calc(r.text);
 const sig=data.map(r=>calc(r.text));
 fs.writeFileSync(out+'/'+n+'.json',JSON.stringify({dataset_sha:manifest.hashes[n],signals:sig}));
 console.log('SIGNALS_READY',n,data.length,JSON.stringify({legacy_ms:sig.reduce((s,r)=>s+r.legacy_ms,0)/sig.length,extract_ms:sig.reduce((s,r)=>s+r.extract_ms,0)/sig.length,guard_all_ms:sig.reduce((s,r)=>s+r.guard_all_ms,0)/sig.length}));
}
