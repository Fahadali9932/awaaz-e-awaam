import fs from 'node:fs';
import crypto from 'node:crypto';
import {normalize,compareSplits} from '../../run013/diagnostics.mjs';
import {evaluatePolicy} from '../../../run007/run010-policy.mjs';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),rows=p=>fs.readFileSync(p,'utf8').split(/\r?\n/).filter(x=>x.trim()).map(JSON.parse);
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const out='independent-input';fs.mkdirSync(out,{recursive:true});
const dump=(n,a)=>fs.writeFileSync(out+'/'+n+'.jsonl',a.map(r=>JSON.stringify(r)).join('\n')+'\n');
const gate=read('frozen/stage2/gate.json'),repair=read('frozen/repair/repair-summary.json');
if(!gate.stage3_authorized||!gate.eligible||JSON.stringify(gate.counts)!==JSON.stringify({train:600,validation:200,calibration:200,holdout:600,safety:200}))throw Error('stage2 admission mismatch');
if(!Object.values(repair.byte_replay).every(r=>r.byte_equal)||repair.counts.train.core_clipped!==1024||repair.repair_admitted!==false)throw Error('repair provenance mismatch');
const sets={};for(const n of ['train','validation','calibration','safety']){sets[n]=rows('frozen/stage2/'+n+'.jsonl');if(sets[n].length!==gate.counts[n]||sets[n].some(r=>r.split!==n))throw Error('bad split '+n);}
for(const n of ['historical','fresh','safety'])sets['legacy_'+n]=rows('frozen/run010/'+n+'.jsonl').map((r,i)=>({...r,id:'legacy-'+n+'-'+i}));
const hold=read('tools/ai_factory/arif/master-program/stage2/holdout-commitment.json');
const raw=Buffer.from(hold.fingerprints_base64,'base64'),fps=new Set(Array.from({length:raw.length/8},(_,i)=>raw.subarray(i*8,i*8+8).toString('hex')));
if(raw.length!==4800||fps.size!==600||sha([...fps].join('\n'))!==hold.hash_manifest_sha256)throw Error('holdout commitment mismatch');
const fp=t=>sha(hold.fingerprint_salt+'|'+t.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}_]+/gu,' ').trim()).slice(0,16);
const evalRows=Object.entries(sets).filter(([k])=>k!=='train').flatMap(([,v])=>v);
const oldVal=rows('frozen/run010/selection.jsonl');
const held=[...evalRows,...oldVal];
const heldKeys=new Set(held.map(r=>normalize(r.text))),heldFamilies=new Set(held.flatMap(r=>[r.family,...(r.root_families??[])].filter(Boolean)));
const seen=new Set(sets.train.map(r=>normalize(r.text)));
if(sets.train.some(r=>heldKeys.has(normalize(r.text))||fps.has(fp(r.text))))throw Error('new training overlap');
const old=rows('frozen/repair/train-legacy-quarantined-excluded.jsonl');
if(old.length!==14322)throw Error('legacy quarantine archive mismatch');
// Do not reintroduce historical/unknown provenance, the clipped candidates,
// old causal templates or ambiguous private-ownership single rows as hard gold.
const allowed=new Set(['dual','same_department','three_domain','informal','ambiguous']);
const sh=t=>{const w=t.split(' ');return new Set(w.length<5?w:Array.from({length:w.length-2},(_,i)=>w.slice(i,i+3).join(' ')));};
const index=new Map(),docs=held.map(r=>sh(normalize(r.text)));
for(const [i,s] of docs.entries())for(const k of s){if(!index.has(k))index.set(k,[]);const v=index.get(k);if(v.length<=500)v.push(i);}
function near(t){const s=sh(t),hits=new Map();const keys=[...s].filter(k=>index.has(k)&&index.get(k).length<=500).sort((a,b)=>index.get(a).length-index.get(b).length||a.localeCompare(b)).slice(0,8);
 for(const k of keys)for(const i of index.get(k))hits.set(i,(hits.get(i)??0)+1);
 for(const [i] of [...hits].sort((a,b)=>b[1]-a[1]||a[0]-b[0]).slice(0,80)){let n=0;for(const k of s)if(docs[i].has(k))n++;if(n/(s.size+docs[i].size-n||1)>=.70)return true;}return false;}
const excluded={},weak=[];
function skip(k){excluded[k]=(excluded[k]??0)+1}
for(const [i,r] of old.entries()){
 if(!allowed.has(r.source)){skip('unapproved_weak_source');continue;}
 const t=normalize(r.text);
 if(!t||r.text.split(/\s+/).length>200||/[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b\d{5}[- ]?\d{7}[- ]?\d\b|(?:\+?92[- ]?|0)3\d{2}[- ]?\d{7}\b/i.test(r.text)){skip('invalid_or_pii_like');continue;}
 if(seen.has(t)||heldKeys.has(t)||fps.has(fp(r.text))){skip('exact_overlap');continue;}
 if(r.family&&heldFamilies.has(r.family)){skip('family_overlap');continue;}
 if(near(t)){skip('near_overlap_candidate');continue;}
 seen.add(t);weak.push({...r,id:'weak-'+i,split:'train',provenance:'legacy-synthetic-weak-unreviewed'});
}
if(weak.length<600)throw Error('weak source too small after screening');
const model=read('frozen/run010/regularized.json'),policy=read('frozen/run010/run010-selected-policy.json');
if(model.sha256_checksum!=='42193be4d8a4127408225adf6b6388ce810475499219bf9c6d32482882554a4a'||policy.name!=='clause_strict'||policy.minProb!==.65)throw Error('baseline mismatch');
for(const [k,a] of Object.entries(sets)){dump(k,a);if(k!=='train'){
 const p=a.map(r=>{const v=evaluatePolicy(r.text,model,policy);return {id:r.id,predicted:v.predicted,review:v.review,valid:true};});dump('baseline_'+k,p);
}}
dump('weak_train',weak);
const report={gold_train:sets.train.length,weak_train:weak.length,weak_sources:Object.fromEntries([...allowed].map(k=>[k,weak.filter(r=>r.source===k).length])),excluded,holdout_plaintext_accessed:false,holdout_fingerprint_collisions:0,legacy_quarantined:1024,limitations:'Weak labels are not independently reviewed; bounded near-match filter cannot prove semantic isolation. Evaluation files used for contamination checks only, not training or calibration except designated calibration set.'};
fs.writeFileSync(out+'/manifest.json',JSON.stringify(report,null,2));console.log('STUDENT_PREP '+JSON.stringify(report));
