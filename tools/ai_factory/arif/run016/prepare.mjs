import fs from 'node:fs';
import crypto from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {buildSemantic} from './semantic.mjs';
import {correctTrainingAssertions} from '../run014/dataset.mjs';
import {auditSplit,compareSplits,normalize} from '../run013/diagnostics.mjs';
import {evaluatePolicy} from '../../run007/run010-policy.mjs';
import {applyV30_1RoutingGuard} from '../../run007/v30_1-routing-guard.ts';
import {predictHead,extractRoute} from '../run012/extractor.mjs';
const D=['kelectric','kmc','kwsc','sbca','ssgc','sswmb'],sets=[...D.map(d=>[d]),...D.flatMap((d,i)=>D.slice(i+1).map(e=>[d,e]))];
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),rows=p=>fs.readFileSync(p,'utf8').split(/\r?\n/u).filter(x=>x.trim()).map(JSON.parse),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const out='semantic-data';fs.mkdirSync(out,{recursive:true});
const mode=process.argv[2];
const newRows=buildSemantic().rows;
if(mode==='prepare'){
 const old=read('frozen/run014/data-manifest.json');
 for(const [n,h] of Object.entries(old.hashes))if(sha(fs.readFileSync('stage2-data/'+n+'.jsonl'))!==h)throw Error('Run014 data mismatch '+n);
 const prior=Object.fromEntries(Object.keys(old.hashes).filter(n=>n.startsWith('validation_')||n.startsWith('regression_')).map(n=>[n,rows('stage2-data/'+n+'.jsonl')]));
 const priorTrain=rows('stage2-data/train.jsonl');
 const oldTrain=correctTrainingAssertions(rows('frozen/run011/train.jsonl')).rows;
 const evalText=new Set([...Object.values(prior).flat(),...newRows.filter(r=>r.split!=='train')].map(r=>normalize(r.text)));
 const train=[...oldTrain,...newRows.filter(r=>r.split==='train')].filter(r=>!evalText.has(normalize(r.text)));
 const seen=new Set([...priorTrain,...train].map(r=>normalize(r.text)));
 const newEval=newRows.filter(r=>r.split!=='train'&&!seen.has(normalize(r.text)));
 const priorKeys=new Set(priorTrain.map(r=>normalize(r.text)));const wholeTrain=[...priorTrain.filter(r=>!evalText.has(normalize(r.text))),...train.filter(r=>!priorKeys.has(normalize(r.text)))];
 const data={train_spans:train,train_whole:wholeTrain,validation_semantic:newEval.filter(r=>r.split==='validation'),regression_semantic:newEval.filter(r=>r.split==='regression'),...prior};
 const hashes={};for(const [n,a] of Object.entries(data)){const p=out+'/'+n+'.jsonl';fs.writeFileSync(p,a.map(r=>JSON.stringify(r)).join('\n')+'\n');hashes[n]=sha(fs.readFileSync(p));}
 const audit={new_train:auditSplit(train),new_validation:auditSplit(data.validation_semantic),new_regression:auditSplit(data.regression_semantic),train_vs_semantic:compareSplits(wholeTrain,data.regression_semantic),excluded_new_eval:newRows.filter(r=>r.split!=='train').length-newEval.length,excluded_old_train:priorTrain.length-priorTrain.filter(r=>!evalText.has(normalize(r.text))).length,counts:Object.fromEntries(Object.entries(data).map(([k,v])=>[k,v.length])),hashes,human_records:0,production_promotion:false};
 fs.writeFileSync(out+'/manifest.json',JSON.stringify(audit,null,2));
 console.log('SEMANTIC_DATA',JSON.stringify({counts:audit.counts,excluded_new_eval:audit.excluded_new_eval,excluded_old_train:audit.excluded_old_train,near_duplicate:audit.train_vs_semantic.near_duplicate,exact_overlap:audit.train_vs_semantic.exact_overlap,formats:{train:audit.new_train.punctuation,validation:audit.new_validation.punctuation,regression:audit.new_regression.punctuation}}));
}else if(['validation','regression'].includes(mode)){
 const m=read(out+'/manifest.json'),r10=read('frozen/run010/regularized.json'),policy=read('frozen/run010/run010-selected-policy.json');
 if(r10.sha256_checksum!=='42193be4d8a4127408225adf6b6388ce810475499219bf9c6d32482882554a4a'||policy.name!=='clause_strict')throw Error('legacy mismatch');
 const m12=read('frozen/run012/manifest.json');for(const [n,h] of Object.entries(m12.hashes))if(sha(fs.readFileSync('frozen/run012/'+n))!==h)throw Error('Run012 mismatch');
 const role=read('frozen/run012/role-model.json'),dept=read('frozen/run012/department-model.json');
 const cfg=m12.candidate;
 for(const n of Object.keys(m.hashes).filter(n=>n.startsWith(mode+'_'))){
  const p=out+'/'+n+'.jsonl';if(sha(fs.readFileSync(p))!==m.hashes[n])throw Error('dataset changed '+n);
  const data=rows(p),encode=p=>D.map(d=>p.predicted.includes(d));
  function calc(text){
   let t=performance.now();const b=evaluatePolicy(text,r10,policy),legacy_ms=performance.now()-t;
   t=performance.now();const e=extractRoute(text,{...cfg,role:s=>predictHead(role,s),dept:s=>{const p=predictHead(dept,s)[0];return {predicted:[p.label],review:false,confidence:p.prob};}}),extract_ms=performance.now()-t;
   t=performance.now();const guards=sets.map(s=>applyV30_1RoutingGuard(text,s).hold),guard_ms=performance.now()-t;
   return {legacy:encode(b),legacy_review:b.review,extract:encode(e),extract_review:e.review,guards,legacy_ms,extract_ms,guard_ms};
  }
  for(const r of data.slice(0,8))calc(r.text);
  fs.writeFileSync(out+'/'+n+'-signals.json',JSON.stringify({sha:m.hashes[n],signals:data.map(r=>calc(r.text))}));
  console.log('SEMANTIC_SIGNALS',n,data.length);
 }
}else throw Error('prepare, validation or regression required');
