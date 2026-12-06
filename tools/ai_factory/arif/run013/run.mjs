import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {performance} from 'node:perf_hooks';
import {auditSplit,compareSplits,activeSpans,guardDecision,slices,measure,normalize} from './diagnostics.mjs';
import {auditNarratives} from '../run011/narratives.mjs';
import {predictHead,extractRoute} from '../run012/extractor.mjs';
import {evaluatePolicy} from '../../run007/run010-policy.mjs';
import {applyV30_1RoutingGuard} from '../../run007/v30_1-routing-guard.ts';
import {assessComplaintDraft} from '../../../../supabase/functions/_shared/v11-engine.ts';

const out='run013-output',root='frozen';fs.mkdirSync(out,{recursive:true});
const write=(n,v)=>fs.writeFileSync(path.join(out,n),JSON.stringify(v,null,2)+'\n');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const rows=p=>fs.readFileSync(p,'utf8').split(/\r?\n/u).filter(x=>x.trim()).map(JSON.parse);
const inventory=read('tools/ai_factory/arif/run013/SOURCES.json');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
const hashes={},dataAudit={},invalidFiles=[],copies=[];
const tracked=execFileSync('git',['ls-files'],{encoding:'utf8'}).trim().split('\n');
const legacy=tracked.filter(p=>/run00[456]|v13[_-][25]|v11_model\.json/i.test(p)).filter(p=>fs.statSync(p).isFile()).map(p=>({path:p,sha256:sha(fs.readFileSync(p)),bytes:fs.statSync(p).size}));
for(const source of inventory.artifacts){
 const dir=path.join(root,source.run),files=walk(dir);
 hashes[source.run]=files.map(p=>({path:path.relative(dir,p),bytes:fs.statSync(p).size,sha256:sha(fs.readFileSync(p))}));
 // Only model/checkpoint files and aggregate JSON reports are copied, never raw historical complaint text.
 for(const p of files){
  if(p.endsWith('.jsonl')){
   try{
    const a=rows(p);
    const labeled=a.filter(r=>typeof r.text==='string'&&Array.isArray(r.expected)&&typeof r.needs_review==='boolean');
    if(labeled.length)dataAudit[p]={...auditSplit(labeled),excluded_unrecognized_rows:a.length-labeled.length};
    else invalidFiles.push({path:p,reason:'not a recognized labeled complaint schema',n:a.length});
   }catch(e){invalidFiles.push({path:p,reason:'JSONL parse failed'});}
  }
  if(!p.endsWith('.json'))continue;
  let j;try{j=read(p);}catch{continue;}
  const isModel=j&&typeof j==='object'&&((typeof j.sha256_checksum==='string'&&Array.isArray(j.departments))||(Array.isArray(j.classes)&&Array.isArray(j.vocab)&&j.classes.every(c=>c.counts&&typeof c.label==='string')));
  if(isModel){
   const dest=path.join(out,'checkpoints',source.run,path.relative(dir,p));fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(p,dest);copies.push({path:path.relative(out,dest),sha256:sha(fs.readFileSync(dest))});
  }
 }
}
const prodPath='supabase/functions/submit-classified-complaint/v11_model.json';
const prodDest=path.join(out,'checkpoints','production','v11_model.json');fs.mkdirSync(path.dirname(prodDest),{recursive:true});fs.copyFileSync(prodPath,prodDest);copies.push({path:path.relative(out,prodDest),sha256:sha(fs.readFileSync(prodDest))});
const freeze={source_inventory:inventory,files:hashes,checkpoint_copies:copies,tracked_legacy_evidence:legacy,limitations:['Run004–006 original training archives may not be recoverable; tracked legacy evidence listed, not assumed equivalent','Raw historical datasets remain at original source artifacts; only hashes recorded here','Consolidated artifact expires; source references/checksums in repository do not constitute permanent raw-data backup']};
write('freeze.json',freeze);
const legacyTrain=rows('frozen/run010/train.jsonl'), historical=rows('frozen/run010/historical.jsonl'), selection=rows('frozen/run010/selection.jsonl'),fresh=rows('frozen/run010/fresh.jsonl'),safety=rows('frozen/run010/safety.jsonl');
const train=rows('frozen/run011/train.jsonl'),val=rows('frozen/run011/validation.jsonl'),reg=rows('frozen/run011/regression.jsonl');
const all=[...train,...val,...reg],errors=auditNarratives(all);if(errors.length)throw Error('Frozen narrative audit failed: '+JSON.stringify(errors));
const cross={legacy_train_selection:compareSplits(legacyTrain,selection),legacy_train_historical:compareSplits(legacyTrain,historical),legacy_train_fresh:compareSplits(legacyTrain,fresh),legacy_train_safety:compareSplits(legacyTrain,safety),narrative_train_validation:compareSplits(train,val),narrative_train_regression:compareSplits(train,reg),legacy_train_narrative_regression:compareSplits(legacyTrain,reg),legacy_plus_narrative_train_historical:compareSplits([...legacyTrain,...train],historical)};
const statusCounts={},spanGroups=new Map(),spanConflicts=[];
for(const r of all)for(const s of r.spans){statusCounts[s.status]=(statusCounts[s.status]??0)+1;const k=normalize(s.text);if(!spanGroups.has(k))spanGroups.set(k,new Set());spanGroups.get(k).add(r.split);}
const crossSplitSpans=[...spanGroups.values()].filter(s=>s.size>1).length;
// Flag explicit assertion-status wording for human review, not automatic relabeling.
const statusCandidates=all.flatMap(r=>r.spans.filter(s=>s.status==='resolved'&&/\b(?:koi|baghair)\b.*\b(?:nahi|nhi)\b|\bband nahi hai\b/iu.test(s.text)).map(s=>({id:r.id,split:r.split,span:s.id,flag:'resolved label may express negation rather than completed repair'})));
const audit={files:dataAudit,unrecognized:invalidFiles,cross_split:cross,narrative:{rows:all.length,span_status_counts:statusCounts,unique_span_texts:spanGroups.size,distinct_span_texts_crossing_splits:crossSplitSpans,status_review_candidates:statusCandidates},limitations:['Near-duplicate search is bounded and lexical; no exhaustive semantic deduplication','Annotation consistency checks cannot verify correctness of human meaning','Historical family and provenance metadata may be missing','No PII-like text or complaint contents are emitted']};
write('dataset-audit.json',audit);
console.log('FREEZE_SUMMARY',JSON.stringify({archives:inventory.artifacts.length,files:Object.values(hashes).reduce((n,a)=>n+a.length,0),checkpoint_copies:copies.length,tracked_legacy:legacy.map(x=>x.path),raw_legacy_republished:false}));
console.log('AUDIT_SUMMARY',JSON.stringify({legacy_train:dataAudit['frozen/run010/train.jsonl'],historical:dataAudit['frozen/run010/historical.jsonl'],narrative_train:dataAudit['frozen/run011/train.jsonl'],narrative_regression:dataAudit['frozen/run011/regression.jsonl'],cross:Object.fromEntries(Object.entries(cross).map(([k,v])=>[k,{train_n:v.train_n,test_n:v.test_n,exact_overlap:v.exact_overlap,label_conflicts:v.label_conflicts,family_overlap:v.family_overlap,near_duplicate:v.near_duplicate,near_searched:v.near_searched}])),narrative:audit.narrative,unrecognized:invalidFiles}));
const production=read(prodPath),frozen=read('frozen/run010/regularized.json'),policy=read('frozen/run010/run010-selected-policy.json');
if(frozen.sha256_checksum!=='42193be4d8a4127408225adf6b6388ce810475499219bf9c6d32482882554a4a'||policy.name!=='clause_strict'||policy.minProb!==.65)throw Error('Frozen Run010 mismatch');
const manifest12=read('frozen/run012/manifest.json');
for(const [p,h] of Object.entries(manifest12.hashes))if(sha(fs.readFileSync('frozen/run012/'+p))!==h)throw Error('Run012 model checksum mismatch '+p);
const roleModel=read('frozen/run012/role-model.json'),departmentModel=read('frozen/run012/department-model.json');
const cfg=manifest12.candidate;if(cfg.head!=='compact')throw Error('Unsupported frozen Run012 selected head');
const base={production:t=>evaluatePolicy(t,production,{}),run009:t=>evaluatePolicy(t,frozen,{}),run010:t=>evaluatePolicy(t,frozen,policy),run012:t=>extractRoute(t,{...cfg,role:s=>predictHead(roleModel,s),dept:s=>{const p=predictHead(departmentModel,s)[0];return {predicted:[p.label],review:false,confidence:p.prob};}})};
function execute(data,fn){
 for(const r of data.slice(0,8))fn(r);
 return data.map(r=>{const t=performance.now();const p=fn(r);return {id:r.id??sha(normalize(r.text)).slice(0,20),text:r.text,expected:r.expected,needs_review:r.needs_review,category:r.category,predicted:p.predicted,review:Boolean(p.review),ms:performance.now()-t,guard_reason:p.guard_reason??null};});
}
const report={};
const narrow=m=>({overall:m.overall,single:m.single,dual:m.dual,mandatory:m.mandatory});
const brief=m=>Object.fromEntries(Object.entries(narrow(m)).map(([k,v])=>[k,v?{n:v.n,exact:v.exact,correct_routing:v.correct_routing,review_sensitivity:v.review_sensitivity,valid_coverage:v.valid_coverage,false_review_rate:v.false_review_rate,missed:v.missed,false_extra:v.false_extra,mean_ms:v.mean_ms,p95_ms:v.p95_ms,errors:v.errors}:null]));
for(const [name,data] of Object.entries({historical,narrative:reg})){
 report[name]={};
 for(const [model,fn] of Object.entries(base)){
  const c=execute(data,r=>fn(r.text));const m=slices(c);report[name][model]=m;
  console.log('DIAGNOSTIC_BASELINE',name,model,JSON.stringify(brief(m)));
 }
}
write('baseline-diagnostics.json',report);
const valid=reg.filter(r=>!r.needs_review&&r.expected.length>0&&activeSpans(r).length>0);
const oracle={};
for(const [model,fn] of Object.entries(base)){
 const raw=execute(valid,r=>fn(r.text));
 const joined=execute(valid,r=>fn(activeSpans(r).join('. ')));
 const separate=execute(valid,r=>{const p=activeSpans(r).map(s=>fn(s));const predicted=[...new Set(p.flatMap(x=>x.predicted))].sort();return {predicted,review:!predicted.length||predicted.length>2||p.some(x=>x.review)};});
 oracle[model]={raw:slices(raw),gold_spans_joined:slices(joined),gold_spans_separate:slices(separate)};
 console.log('ORACLE_EXTRACTION',model,JSON.stringify(Object.fromEntries(Object.entries(oracle[model]).map(([k,v])=>[k,brief(v)]))));
}
const guardReport={};
for(const [name,data] of Object.entries({historical,narrative:reg,safety})){
 const raw=execute(data,r=>base.run010(r.text));
 const gold=execute(data,r=>guardDecision(r.text,r.expected,applyV30_1RoutingGuard));
 const retained=execute(data,r=>{const g=guardDecision(r.text,r.expected,applyV30_1RoutingGuard);const u=assessComplaintDraft(r.text,frozen);return {...g,review:g.review||u.state!=='ready'||Boolean(u.prediction?.needsReview)};});
 const goldDecision=execute(data,r=>({predicted:r.expected,review:r.needs_review}));
 guardReport[name]={raw:slices(raw),gold_labels_guard_only:slices(gold),gold_labels_upstream_hold_preserved:slices(retained),gold_labels_gold_review_ceiling:slices(goldDecision),guard_reasons:gold.reduce((o,r)=>(o[r.guard_reason??'none']=(o[r.guard_reason??'none']??0)+1,o),{})};
 console.log('ORACLE_ROUTING',name,JSON.stringify(Object.fromEntries(Object.entries(guardReport[name]).filter(([k])=>k!=='guard_reasons').map(([k,v])=>[k,brief(v)]))),JSON.stringify(guardReport[name].guard_reasons));
}
write('oracle-diagnostics.json',{extraction:oracle,routing:guardReport,limitations:['Gold extraction uses only annotated valid narrative cases, not historical data lacking spans','Gold labels passed to actual guard; upstream hold retained separately; this is not injection into full production understanding engine','Gold review ceiling is tautological and not model performance','Oracle results are counterfactual diagnostic, never deployment evidence']});
const human={status:'collection_protocol_ready',independent_human_records:0,benchmark_frozen:false,consent_verified:false,blind_double_annotation_completed:false,target:300,protocol:'tools/ai_factory/arif/run013/HUMAN_BENCHMARK_PROTOCOL.md',release_gate:'blocked pending actual independent human contributions'};
write('human-benchmark-status.json',human);
write('stage1-summary.json',{freeze:{archives:inventory.artifacts.length,files:Object.values(hashes).reduce((n,a)=>n+a.length,0),checkpoint_copies:copies.length,tracked_legacy_count:legacy.length},audit:{cross:Object.fromEntries(Object.entries(cross).map(([k,v])=>[k,{train_n:v.train_n,test_n:v.test_n,exact_overlap:v.exact_overlap,label_conflicts:v.label_conflicts,family_overlap:v.family_overlap,near_duplicate:v.near_duplicate}])),status_review_candidates:statusCandidates.length},baseline:Object.fromEntries(Object.entries(report).map(([k,v])=>[k,Object.fromEntries(Object.entries(v).map(([m,s])=>[m,brief(s)]))])),oracle_extraction:Object.fromEntries(Object.entries(oracle).map(([k,v])=>[k,Object.fromEntries(Object.entries(v).map(([m,s])=>[m,brief(s)]))])),oracle_routing:Object.fromEntries(Object.entries(guardReport).map(([k,v])=>[k,Object.fromEntries(Object.entries(v).filter(([m])=>m!=='guard_reasons').map(([m,s])=>[m,brief(s)]))])),human,selection_performed:false,production_promotion:false});
console.log('STAGE1_STATUS',JSON.stringify({freeze:'verified_available_sources',audit:'automated_completed',root_cause:'diagnostic_completed',oracles:'completed',human_benchmark:human.status,independent_records:0,production_promotion:false,selection_performed:false}));
