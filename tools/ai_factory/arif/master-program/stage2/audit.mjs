import fs from 'node:fs';
import crypto from 'node:crypto';
import {auditSplit,compareSplits,normalize,measure} from '../../run013/diagnostics.mjs';
import {evaluatePolicy} from '../../../run007/run010-policy.mjs';
import {buildStudy} from '../../run014/dataset.mjs';
const D={e:'kelectric',r:'kmc',w:'kwsc',b:'sbca',g:'ssgc',s:'sswmb',n:null};
const ROLES=['affirmed','consequence','negated','resolved','context','uncertain'];
export const TARGETS={train:600,validation:200,calibration:200,holdout:600,safety:200};
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),rows=p=>fs.readFileSync(p,'utf8').split(/\r?\n/).filter(x=>x.trim()).map(JSON.parse);
export const DATA_FILES=['pilot.txt','narratives-train.txt','narratives-evaluation-draft.txt','colloquial-hard-cases.txt'];
export function readCandidate(){
 return parsePilot(DATA_FILES.map(n=>fs.readFileSync(new URL('./'+n,import.meta.url),'utf8').trim()).join('\n'));
}
export function parsePilot(raw){
 return raw.split(/\r?\n/).filter(x=>x.trim()&&!x.startsWith('#')).map((line,i)=>{
  const [split,family,category,review,body,...extra]=line.split('|');
  if(!Object.hasOwn(TARGETS,split)||!family||!category||!['0','1'].includes(review)||!body||extra.length)throw Error('bad record '+i);
  let text='',spans=[];
  for(const p of body.split('~')){
   const m=p.match(/^([erwbg sn])\/([a-z]+)\/(.+)$/u);
   if(!m||!Object.hasOwn(D,m[1])||!ROLES.includes(m[2]))throw Error('bad span '+i);
   if(text)text+=' ';
   const start=text.length;text+=m[3];
   spans.push({id:'s'+spans.length,start,end:text.length,text:m[3],department:D[m[1]],status:m[2]});
  }
  const active=spans.filter(s=>s.status==='affirmed');
  const expected=[...new Set(active.map(s=>s.department).filter(Boolean))].sort();
  const relations=[];
  const consequences=spans.filter(s=>s.status==='consequence');
  if(consequences.length){
   if(active.length>1&&category!=='causal_plus_independent')throw Error('ambiguous causal root '+i);
   if(!active.length)throw Error('missing causal root '+i);
   for(const s of consequences)relations.push({from:active[0].id,to:s.id,type:'causes_consequence'});
  }
  for(let j=0;j<active.length;j++)for(let k=j+1;k<active.length;k++)relations.push({from:active[j].id,to:active[k].id,type:active[j].department===active[k].department?'same_department':'independent'});
  return {id:'mp2-'+i,split,family:'mp2-'+family,category,text,expected,needs_review:review==='1',provenance:'ai-authored-direct-pilot',spans,relations};
 });
}
export function validate(a){
 const errors=[],seen=new Set(),families=new Map();
 for(const r of a){
  const n=normalize(r.text);
  if(seen.has(n))errors.push('duplicate:'+r.id);seen.add(n);
  if(families.has(r.family)&&families.get(r.family)!==r.split)errors.push('family crossing:'+r.family);families.set(r.family,r.split);
  const actual=[...new Set(r.spans.filter(s=>s.status==='affirmed').map(s=>s.department))].sort();
  if(actual.includes(null)||actual.join('+')!==r.expected.join('+'))errors.push('active mismatch:'+r.id);
  if((!r.expected.length||r.expected.length>2||r.spans.some(s=>s.status==='uncertain'))&&!r.needs_review)errors.push('review mismatch:'+r.id);
  if(r.split==='safety'&&!r.needs_review)errors.push('safety not review:'+r.id);
  for(const s of r.spans)if(r.text.slice(s.start,s.end)!==s.text)errors.push('offset:'+r.id);
  for(const e of r.relations){const f=r.spans.find(s=>s.id===e.from),t=r.spans.find(s=>s.id===e.to);if(!f||!t||f===t)errors.push('edge:'+r.id);else if(e.type==='causes_consequence'&&(f.status!=='affirmed'||t.status!=='consequence'))errors.push('cause role:'+r.id);}
 }
 const audit=auditSplit(a);for(const k of ['invalid','review_contract_violations','pii_like','over_limit','missing_family','missing_provenance','conflicting_groups'])if(audit[k])errors.push(k+':'+audit[k]);
 return errors;
}
export function gate({counts,errors,overlaps,semanticReviewed,sourceAdmission,holdoutSealed,failureSemanticReviewed}){
 const blockers=[];
 for(const [s,n] of Object.entries(TARGETS))if((counts[s]??0)<n)blockers.push(s+' count '+(counts[s]??0)+'/'+n);
 if(errors.length)blockers.push('structural integrity issues: '+errors.length);
 if(overlaps.some(r=>r.exact_overlap||r.family_overlap||r.label_conflicts))blockers.push('cross-split contamination');
 if(semanticReviewed<100)blockers.push('100 stratified semantic reviews not verified: '+semanticReviewed);
 if(failureSemanticReviewed<200)blockers.push('200 failure semantic reviews not verified: '+failureSemanticReviewed);
 if(!sourceAdmission)blockers.push('external source admission/PII screening incomplete');
 if(!holdoutSealed)blockers.push('new final test not sealed (public direct pilot is not final test)');
 return {eligible:blockers.length===0,blockers,stage3_authorized:blockers.length===0};
}
function stratify(a,n,key){
 const groups=new Map();for(const r of a){const k=key(r);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);}
 for(const v of groups.values())v.sort((a,b)=>sha(a.id).localeCompare(sha(b.id)));
 const out=[];while(out.length<n&&[...groups.values()].some(g=>g.length)){for(const k of [...groups.keys()].sort()){if(out.length>=n)break;if(groups.get(k).length)out.push(groups.get(k).shift());}}
 return out;
}
function failureType(r){
 const missing=r.expected.filter(d=>!r.predicted.includes(d)),extra=r.predicted.filter(d=>!r.expected.includes(d));
 return r.needs_review&&!r.review?'unsafe_auto':!r.needs_review&&r.review?'false_review':missing.length&&extra.length?'wrong_set':missing.length?'missed_department':extra.length?'extra_department':'other';
}
function main(){
 const root='master-stage2-output';fs.mkdirSync(root,{recursive:true});
 const save=(n,d)=>fs.writeFileSync(root+'/'+n+'.json',JSON.stringify(d,null,2)+'\n');
 const a=readCandidate();const errors=validate(a);
 const counts=Object.fromEntries(Object.keys(TARGETS).map(s=>[s,a.filter(r=>r.split===s).length]));
 const groups=Object.fromEntries(Object.keys(TARGETS).map(s=>[s,a.filter(r=>r.split===s)]));
 const overlaps=[];for(const [i,x] of Object.keys(groups).entries())for(const y of Object.keys(groups).slice(i+1))overlaps.push({from:x,to:y,...compareSplits(groups[x],groups[y])});
 const frozen=read('frozen/run014/data-manifest.json');
 const old=rows('frozen/run010/selection.jsonl'),nar=rows('frozen/run011/validation.jsonl'),newVal=buildStudy().rows.filter(r=>r.split==='validation');
 const sources={validation_legacy:old,validation_narrative:nar,validation_new:newVal};
 for(const [n,z] of Object.entries(sources))if(sha(z.map(r=>JSON.stringify(r)).join('\n')+'\n')!==frozen.hashes[n])throw Error('frozen validation mismatch '+n);
 const model=read('frozen/run010/regularized.json'),policy=read('frozen/run010/run010-selected-policy.json');
 if(model.sha256_checksum!=='42193be4d8a4127408225adf6b6388ce810475499219bf9c6d32482882554a4a'||policy.name!=='clause_strict')throw Error('baseline mismatch');
 const legacyTrain=rows('frozen/run010/train.jsonl');
 const priorOverlaps=compareSplits(legacyTrain,a);
 const priorValidationOverlaps=compareSplits(Object.values(sources).flat(),a);
 if(priorValidationOverlaps.exact_overlap||priorValidationOverlaps.family_overlap||priorValidationOverlaps.label_conflicts)errors.push('prior validation exact/family conflict');
 if(priorOverlaps.exact_overlap||priorOverlaps.family_overlap||priorOverlaps.label_conflicts)errors.push('prior train exact/family conflict');
 const prediction=[];
 for(const [source,z] of Object.entries(sources))for(const [i,r] of z.entries()){
  const p=evaluatePolicy(r.text,model,policy);prediction.push({...r,...p,source,id:source+'-'+i});
 }
 const allFailures=prediction.filter(r=>r.needs_review?!r.review:r.review||r.expected.slice().sort().join('+')!==r.predicted.slice().sort().join('+'));
 const sample=stratify(allFailures,200,r=>r.source+'|'+failureType(r)+'|'+(r.category??'unknown'));
 const auditRows=sample.map(r=>({id:r.id,text_sha256:sha(normalize(r.text)),source:r.source,category:r.category??'unknown',expected:r.expected,predicted:r.predicted,needs_review:r.needs_review,review:r.review,failure_type:failureType(r),missing:r.expected.filter(d=>!r.predicted.includes(d)),extra:r.predicted.filter(d=>!r.expected.includes(d)),semantic_adjudication:'not_performed'}));
 save('failure-audit-200',auditRows);
 const reviewSample=stratify(a,100,r=>r.split+'|'+r.category);
 save('structural-review-sample',reviewSample.map(r=>({id:r.id,split:r.split,family:r.family,category:r.category,expected:r.expected,needs_review:r.needs_review,offset_and_role_contract_checked:true,semantic_adjudication:'not independently performed'})));
 const diversity=Object.fromEntries(Object.entries(groups).map(([k,v])=>{
  const active=v.flatMap(r=>r.spans.filter(s=>s.status==='affirmed').map(s=>normalize(s.text)));
  const pairs=Object.fromEntries(['kelectric','kmc','kwsc','sbca','ssgc','sswmb'].flatMap((d,i,all)=>all.slice(i+1).map(e=>{const p=[d,e].sort().join('+');return [p,v.filter(r=>!r.needs_review&&r.expected.join('+')===p).length]})));
  const roles=Object.fromEntries(ROLES.map(role=>[role,v.flatMap(r=>r.spans).filter(s=>s.status===role).length]));
  return [k,{n:v.length,families:new Set(v.map(r=>r.family)).size,active_mentions:active.length,unique_active_expressions:new Set(active).size,pairs,roles,lengths:auditSplit(v).lengths,punctuation:auditSplit(v).punctuation}];
 }));
 const integrity={counts,targets:TARGETS,errors,overlaps,priorOverlaps,priorValidationOverlaps,diversity,files:Object.fromEntries(DATA_FILES.map(n=>[n,sha(fs.readFileSync(new URL('./'+n,import.meta.url)))])),unique_families:new Set(a.map(r=>r.family)).size,unique_active_expressions:new Set(a.flatMap(r=>r.spans.filter(s=>s.status==='affirmed').map(s=>normalize(s.text)))).size,format:auditSplit(a).punctuation,lengths:auditSplit(a).lengths,categories:auditSplit(a).categories,by_split:Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,auditSplit(v)])),pilot_sha256:sha(JSON.stringify(a)),semanticReviewed:0,failureSemanticReviewed:0,structural_review_n:reviewSample.length,failure_audit_n:auditRows.length,sourceAdmission:false,holdoutSealed:false,human_records:0,production_promotion:false};
 const g=gate(integrity);save('integrity',integrity);save('gate',g);save('failure-summary',{sources:Object.fromEntries(Object.entries(sources).map(([k,v])=>[k,v.length])),all_failures:allFailures.length,sampled:auditRows.length,types:Object.fromEntries([...new Set(auditRows.map(r=>r.failure_type))].map(k=>[k,auditRows.filter(r=>r.failure_type===k).length])),metrics:measure(prediction),semantic_review_completed:0});
 fs.writeFileSync(root+'/pilot.jsonl',a.map(r=>JSON.stringify(r)).join('\n')+'\n');
 console.log('MASTER_STAGE2',JSON.stringify({counts,unique_families:integrity.unique_families,unique_active_expressions:integrity.unique_active_expressions,errors,near_candidates:overlaps.reduce((n,x)=>n+x.near_duplicate,0),prior_overlap:priorOverlaps.exact_overlap,prior_near:priorOverlaps.near_duplicate,prior_validation_overlap:priorValidationOverlaps.exact_overlap,prior_validation_near:priorValidationOverlaps.near_duplicate,diversity:Object.fromEntries(Object.entries(diversity).map(([k,v])=>[k,{families:v.families,unique_active_expressions:v.unique_active_expressions,dual_pairs:Object.values(v.pairs).filter(n=>n>0).length,roles:v.roles,lengths:v.lengths,punctuation:v.punctuation}])),format:integrity.format,lengths:integrity.lengths,all_failures:allFailures.length,sampled:auditRows.length,types:read(root+'/failure-summary.json').types,structural_review_n:reviewSample.length,gate:g}));
}
if(process.argv[1]?.endsWith('/audit.mjs'))main();
