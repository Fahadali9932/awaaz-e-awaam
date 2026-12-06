import fs from 'node:fs';
import crypto from 'node:crypto';
import {parsePilot,validate,gate,TARGETS} from './audit.mjs';
import {normalize,auditSplit,compareSplits} from '../../run013/diagnostics.mjs';
const local=n=>new URL('./'+n,import.meta.url);
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const rows=p=>fs.readFileSync(p,'utf8').split(/\r?\n/).filter(s=>s.trim()).map(JSON.parse);
const lines=n=>fs.readFileSync(local(n),'utf8').split(/\r?\n/).filter(s=>s.trim()&&!s.startsWith('#')).map(s=>s.split('|'));
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const out='master-stage2-final-output';fs.mkdirSync(out,{recursive:true});
const save=(n,x)=>fs.writeFileSync(out+'/'+n+'.json',JSON.stringify(x,null,2)+'\n');
const D=['e','r','w','b','g','s'];
const departments={e:'kelectric',r:'kmc',w:'kwsc',b:'sbca',g:'ssgc',s:'sswmb'};
const known=read('frozen/quality/quality-gate.json');
const clean=rows('frozen/quality/candidate-filtered.jsonl');
if(known.retained_candidates!==432||known.semanticReviewed!==100||known.failureSemanticReviewed!==200||!known.sourceAdmission||clean.length!==432)throw Error('missing verified quality evidence');
const failure=read('frozen/quality/failure-review-ledger.json');
if(failure.length!==200||new Set(failure.map(r=>r.id)).size!==200)throw Error('failure ledger invalid');
const repair=read('frozen/repair/repair-summary.json');
if(!Object.values(repair.byte_replay).every(x=>x.byte_equal)||repair.counts.train.core_clipped!==1024||repair.counts.validation.core_clipped!==53||repair.repair_admitted)throw Error('repair evidence mismatch');
const hold=read(local('holdout-commitment.json'));
const packed=Buffer.from(hold.fingerprints_base64,'base64');
const fps=Array.from({length:packed.length/8},(_,i)=>packed.subarray(i*8,i*8+8).toString('hex'));
if(packed.length!==4800||new Set(fps).size!==600||hash(fps.join('\n'))!==hold.hash_manifest_sha256||hold.n!==600)throw Error('holdout commitment mismatch');
const fpSet=new Set(fps);
const fp=t=>hash(hold.fingerprint_salt+'|'+t.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}_]+/gu,' ').trim()).slice(0,16);
const oldNames=['train','selection','historical','fresh','safety'];
const old=oldNames.flatMap(n=>rows('frozen/run010/'+n+'.jsonl').map(r=>({...r,archive:n})));
const priorSet=new Set(old.map(r=>normalize(r.text)));
const priorHoldHits=old.filter(r=>fpSet.has(fp(r.text))).map(r=>({archive:r.archive,sha:hash(normalize(r.text))}));
const publicDraft=clean.filter(r=>r.split==='holdout');
const retained=clean.filter(r=>r.split!=='holdout');
const allText=new Set(retained.map(r=>normalize(r.text)));
const authoredRoots=new Map(),rootOwners=new Map(),excluded=[],newRows=[];
const addRoot=(split,id,dept,text,context='')=>{
 if(!['train','validation','calibration','safety'].includes(split)||!D.includes(dept)||!id||!text)throw Error('invalid source root');
 const key=normalize(text);
 if(rootOwners.has(key)&&rootOwners.get(key)!==split)throw Error('root split contamination '+id);
 rootOwners.set(key,split);
 if(authoredRoots.has(id))throw Error('duplicate root ID '+id);
 const r={split,id,dept,text,context};authoredRoots.set(id,r);return r;
};
for(const file of ['expansion-train-roots.txt','expansion-dev-cal-roots.txt'])for(const [split,id,dept,text,context=''] of lines(file))addRoot(split,id,dept,text,context);
if(authoredRoots.size!==270)throw Error('authored root count '+authoredRoots.size);
const safetyLines=lines('expansion-safety-roots.txt');
for(const [kind,dept,text] of safetyLines.filter(x=>x[0]==='root'))addRoot('safety','safe-root-'+authoredRoots.size,dept,text);
const causal=lines('expansion-causal-roots.txt').map(([split,id,dept,text,effectDept,effect])=>({...addRoot(split,id,dept,text),effectDept,effect}));
if(causal.length!==42)throw Error('causal source count');
const baseRoots=[...authoredRoots.values()].filter(r=>!r.id.startsWith('ca-'));
const counts=()=>Object.fromEntries(Object.keys(TARGETS).map(k=>[k,retained.filter(r=>r.split===k).length+newRows.filter(r=>r.split===k).length]));
const role=(d,r,t)=>d+'/'+r+'/'+t;
const part=r=>role(r.dept,'affirmed',r.text);
const join=(...a)=>a.filter(Boolean).join('~');
const context=r=>r.context?role('n','context',r.context):'';
let serial=0;
function add(split,category,review,body,rootIds,provenance){
 if(counts()[split]>=TARGETS[split])return false;
 const id='mp2-exp-'+(++serial);
 const r=parsePilot([split,id,category,review?'1':'0',body].join('|'))[0];
 r.id=id;r.family='mp2-exp-family-'+rootIds.slice().sort().join('+');r.root_families=rootIds.slice().sort();r.provenance=provenance;
 const key=normalize(r.text);
 if(priorSet.has(key)||allText.has(key)||fpSet.has(fp(r.text))||r.text.split(/\s+/u).length>200){
  excluded.push({id,split,category,reason:priorSet.has(key)?'prior_exact':allText.has(key)?'candidate_exact':fpSet.has(fp(r.text))?'holdout_fingerprint_match':'over_limit'});return false;
 }
 const errs=validate([r]);if(errs.length){excluded.push({id,split,category,reason:errs.join(';')});return false;}
 if(rootIds.some(k=>authoredRoots.has(k)&&authoredRoots.get(k).split!==split))throw Error('root split violation');
 allText.add(key);newRows.push(r);return true;
}
for(const r of baseRoots.filter(r=>r.split!=='safety'))add(r.split,'single',false,join(context(r),part(r)),[r.id],'ai-authored-direct-root');
for(const [i,r] of causal.entries()){
 const consequence=role(r.effectDept,'consequence',(i%2?'':'isi wajah se ')+r.effect+(i%2?' kyun ke':''));
 add(r.split,i%2?'causal_reverse':'causal',false,i%2?join(consequence,part(r)):join(part(r),consequence),[r.id],'ai-authored-direct-causal');
}
for(const [i,[category,t]] of safetyLines.filter(x=>x[0]!=='root').entries())add('safety',category,true,role('n',category==='out_of_scope'?'context':'uncertain',t),['safety-direct-'+i],'ai-authored-direct-review');
// Source root IDs are tracked on all compositions; no generated wrapper-only duplicates.
const by=(split,d)=>baseRoots.filter(r=>r.split===split&&r.dept===d);
const pairs=D.flatMap((d,i)=>D.slice(i+1).map(e=>[d,e]));
for(const split of ['train','validation','calibration']){
 const maxRounds=split==='train'?8:3;
 for(let round=0;round<maxRounds;round++)for(const [i,[d,e]] of pairs.entries()){
  const a=by(split,d),b=by(split,e),p=a[(round*3+i)%a.length],q=b[(round*5+i*2+1)%b.length];
  const order=round%2?[q,p]:[p,q];
  add(split,'dual',false,join(part(order[0])+'.',role(order[1].dept,'affirmed','Iske ilawa alag masla: '+order[1].text)),[p.id,q.id],'ai-authored-controlled-composition');
 }
 for(let j=0;j<(split==='train'?5:2);j++)for(const [i,d] of D.entries()){
  const a=by(split,d),p=a[(j*3+i)%a.length],q=a[(j*3+i+1)%a.length];
  add(split,'same_department',false,join(part(p)+'.',role(q.dept,'affirmed','Doosri location par '+q.text)),[p.id,q.id],'ai-authored-controlled-composition');
 }
 for(const [i,r] of causal.filter(r=>r.split===split).entries()){
  const d=D[(D.indexOf(r.dept)+1+i%5)%6],a=by(split,d),q=a[(i*3+2)%a.length];
  add(split,'causal_plus_independent',false,join(part(r)+'.',role(r.effectDept,'consequence','Isi wajah se '+r.effect+'.'),role(q.dept,'affirmed','Is se alag ek aur fault hai: '+q.text)),[r.id,q.id],'ai-authored-controlled-composition');
 }
 // Explicit denial of a complete fault proposition; the active source is distinct.
 for(let j=0;j<12&&counts()[split]<TARGETS[split];j++)for(const [i,[d,e]] of pairs.entries()){
  const a=by(split,d),b=by(split,e),p=a[(j+i)%a.length],q=b[(j*3+i+2)%b.length];
  add(split,'negated',false,join(role(p.dept,'negated','Yeh report ghalat hai ke '+p.text+'. Yeh fault nahi hai.'),role(q.dept,'affirmed','Asal shikayat yeh hai ke '+q.text)),[p.id,q.id],'ai-authored-controlled-contrast');
 }
}
const triples=D.flatMap((d,i)=>D.slice(i+1).flatMap((e,j)=>D.slice(i+j+2).map(f=>[d,e,f])));
if(triples.length!==20)throw Error('triple coverage');
for(let round=0;round<20&&counts().safety<TARGETS.safety;round++)for(const [i,ds] of triples.entries()){
 const picked=ds.map((d,j)=>by('safety',d)[(round*(j+1)+i+j)%by('safety',d).length]);
 const ordered=round%2?[picked[2],picked[0],picked[1]]:picked;
 add('safety','triple',true,join(part(ordered[0])+'.',role(ordered[1].dept,'affirmed','Alag se '+ordered[1].text+'.'),role(ordered[2].dept,'affirmed','Teesra independent fault '+ordered[2].text)),picked.map(r=>r.id),'ai-authored-controlled-composition');
}
const all=[...retained,...newRows],actual=counts();
const errors=validate(all);
const publicHoldMatches=all.filter(r=>fpSet.has(fp(r.text))).map(r=>r.id);
const draftHoldMatches=publicDraft.filter(r=>fpSet.has(fp(r.text))).map(r=>r.id);
const groups=Object.fromEntries(['train','validation','calibration','safety'].map(k=>[k,all.filter(r=>r.split===k)]));
const overlaps=[];for(const [i,k] of Object.keys(groups).entries())for(const l of Object.keys(groups).slice(i+1))overlaps.push({from:k,to:l,...compareSplits(groups[k],groups[l])});
const priorOverlaps=compareSplits(old,all);
if(priorOverlaps.exact_overlap||priorOverlaps.label_conflicts||priorOverlaps.family_overlap)errors.push('prior corpus contamination');
if(priorHoldHits.length||publicHoldMatches.length||draftHoldMatches.length)errors.push('holdout exact fingerprint collisions');
const rootSplits=new Map();for(const r of all)for(const k of r.root_families??[r.family]){if(rootSplits.has(k)&&rootSplits.get(k)!==r.split)errors.push('root lineage cross-split '+k);rootSplits.set(k,r.split);}
const report=Object.fromEntries(Object.entries(groups).map(([k,v])=>{
 const a=v.flatMap(r=>r.spans.filter(s=>s.status==='affirmed').map(s=>normalize(s.text)));
 const ps=Object.fromEntries(pairs.map(ds=>{const label=ds.map(d=>departments[d]).sort().join('+');return [label,v.filter(r=>!r.needs_review&&r.expected.join('+')===label).length]}));
 return [k,{n:v.length,provenance:Object.fromEntries([...new Set(v.map(r=>r.provenance))].map(p=>[p,v.filter(r=>r.provenance===p).length])),unique_active_expressions:new Set(a).size,root_families:new Set(v.flatMap(r=>r.root_families??[r.family])).size,pairs:ps,lengths:auditSplit(v).lengths,roles:auditSplit(v).role_counts??null,mandatory_review:v.filter(r=>r.needs_review).length}];
}));
const countsFinal={...actual,holdout:600};
const holdoutSealed=priorHoldHits.length===0&&publicHoldMatches.length===0&&draftHoldMatches.length===0;
const evidence={counts:countsFinal,errors,overlaps,semanticReviewed:known.semanticReviewed,failureSemanticReviewed:known.failureSemanticReviewed,sourceAdmission:known.sourceAdmission,holdoutSealed};
const decision=gate(evidence);
const nearTotal=overlaps.reduce((s,r)=>s+r.near_duplicate,0);
const result={...evidence,...decision,provenance:report,original_retained:retained.length,public_draft_excluded:publicDraft.length,additional_rows:newRows.length,source_roots:authoredRoots.size,causal_sources:causal.length,safety_direct_sources:safetyLines.filter(x=>x[0]!=='root').length,excluded,priorOverlaps,near_cross_split:nearTotal,holdout:{n:600,exact_fingerprint_collisions:{legacy:priorHoldHits,development:publicHoldMatches,public_draft:draftHoldMatches},plaintext_sha256:hold.sha256_plaintext_jsonl,ciphertext_sha256:hold.sha256_ciphertext,provenance:hold.provenance,operational_isolation_only:true},legacy_repair:{train_clipped:1024,validation_clipped:53,repair_admitted:false},human_data:0,training_performed:false,production_modified:false,limitations:['Compositions share roots inside splits; not independent observations; counts do not imply linguistic diversity.','Same-assistant 100-case review applies to original pilot; expansion has structural checks, not independent semantic adjudication.','Bounded lexical near-duplicate audit and salted exact fingerprints cannot establish semantic independence.','Public safety set is excluded from training/selection but not confidential.','Final holdout private and encrypted; not human-authored or blind to its author.','Source admission is only 24 screened spelling candidates, not raw text.']};
// Do not claim the scientific gate if cross-split near candidates have not been adjudicated.
if(nearTotal>0){result.eligible=false;result.stage3_authorized=false;result.blockers.push('cross-split near-duplicate candidates require adjudication: '+nearTotal);}
for(const [k,v] of Object.entries(groups))fs.writeFileSync(out+'/'+k+'.jsonl',v.map(r=>JSON.stringify(r)).join('\n')+'\n');
save('manifest',result);save('gate',{eligible:result.eligible,stage3_authorized:result.stage3_authorized,blockers:result.blockers,counts:countsFinal});
console.log('STAGE2_FINAL',JSON.stringify({counts:countsFinal,additional_rows:newRows.length,source_roots:authoredRoots.size,report,errors,excluded_n:excluded.length,near_cross_split:nearTotal,near_prior:priorOverlaps.near_duplicate,holdout_hits:[priorHoldHits.length,publicHoldMatches.length,draftHoldMatches.length],gate:{eligible:result.eligible,stage3_authorized:result.stage3_authorized,blockers:result.blockers}}));
