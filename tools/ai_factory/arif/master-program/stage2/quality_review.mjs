import fs from 'node:fs';
import crypto from 'node:crypto';
import {readCandidate,validate,gate,DATA_FILES,TARGETS} from './audit.mjs';
import {compareSplits,auditSplit} from '../../run013/diagnostics.mjs';
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const local=n=>new URL('./'+n,import.meta.url);
const out='master-stage2-quality-output';fs.mkdirSync(out,{recursive:true});
const save=(n,v)=>fs.writeFileSync(out+'/'+n+'.json',JSON.stringify(v,null,2)+'\n');
const before=read('frozen/stage2/integrity.json'),all=readCandidate();
if(all.length!==435||sha(JSON.stringify(all))!==before.pilot_sha256)throw Error('original dataset hash mismatch');
for(const n of DATA_FILES)if(sha(fs.readFileSync(local(n)))!==before.files[n])throw Error('source file mismatch '+n);
const D={e:'kelectric',r:'kmc',w:'kwsc',b:'sbca',g:'ssgc',s:'sswmb'};
const parse=n=>fs.readFileSync(local(n),'utf8').split(/\r?\n/).filter(s=>/^(mp2-\d+|validation_(?:legacy|narrative|new)-\d+)\|/.test(s)).map(s=>s.split('|'));
const rowMap=new Map(all.map(r=>[r.id,r]));
const review=parse('semantic-review-100.txt');
if(review.length!==100||new Set(review.map(r=>r[0])).size!==100)throw Error('review sample count');
const raw=DATA_FILES.flatMap(n=>fs.readFileSync(local(n),'utf8').split(/\r?\n/).filter(s=>s.trim()&&!s.startsWith('#')));
const groups=new Map();
for(const [i,line] of raw.entries()){
 const r=all[i],n=line.split('|')[4].split(/\s+/).length,k=r.split+'|'+r.category+'|'+(n>50?'long':n>25?'mid':'short');
 if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r.id);
}
const keys=[...groups.keys()].sort(),sample=[];
while(sample.length<100&&keys.some(k=>groups.get(k).length))for(const k of keys){if(groups.get(k).length&&sample.length<100)sample.push(groups.get(k).shift());}
if(new Set(sample).size!==100||review.some((r,i)=>r[0]!==sample[i]))throw Error('review sampling provenance mismatch');
const quarantined=new Set(),reviewed=[];
for(const [id,disposition,labels,needs,reason] of review){
 const r=rowMap.get(id);if(!r||!['accept','quarantine'].includes(disposition)||!['0','1'].includes(needs)||!reason||reason.length<20)throw Error('invalid review '+id);
 const expected=labels==='-'?[]:labels.split(',').map(k=>D[k]).sort();
 if(expected.some(d=>!d))throw Error('invalid review label '+id);
 if(disposition==='accept'&&(expected.join('+')!==r.expected.join('+')||(needs==='1')!==r.needs_review))throw Error('accepted review disagrees with source '+id);
 if(disposition==='quarantine')quarantined.add(id);
 reviewed.push({id,disposition,reviewed_expected:expected,reviewed_needs_review:needs==='1',reason,source_text_sha256:sha(r.text),reviewer:'same-assistant AI second pass; not independent human review'});
}
const originalFailures=read('frozen/stage2/failure-audit-200.json');
const diagnostics=read('frozen/stage2b/failure-diagnostics-200.json');
if(originalFailures.length!==200||diagnostics.length!==200)throw Error('failure evidence count');
const fMap=new Map(originalFailures.map(r=>[r.id,r])),dMap=new Map(diagnostics.map(r=>[r.id,r]));
const fReviews=['failure-semantic-review.txt',...Array.from({length:5},(_,i)=>'failure-review-batch'+(i+1)+'.txt')].flatMap(parse);
if(fReviews.length!==200||new Set(fReviews.map(r=>r[0])).size!==200)throw Error('failure review count');
const fLedger=fReviews.map(([id,judgment,reason])=>{
 if(!fMap.has(id)||!dMap.has(id)||!judgment||!reason||reason.length<20)throw Error('unverified failure review '+id);
 return {id,judgment,reason,text_sha256:fMap.get(id).text_sha256,reviewer:'same-assistant AI case-level second pass of hash-verified synthetic validation examples'};
});
const corpus=read('frozen/stage2a/corpus-screen.json').uci458;
if(corpus.archive_sha256!=='78e7cd1d7b0dc8e960a52c9151fc3114c70a3809111d3421581bbad931a6f5a8'||corpus.files?.[0]?.sha256!=='d9b54d3685b6ef691cb4a2cc0783fc189dcfa0560cca9afec1099b015c798c7c')throw Error('external source evidence mismatch');
const whitelist={negation:['nahi','nahin','nhi','nhin','nahee'],cause:['wajah','waja','wja','wajha'],resolved:['theek','thik','thek'],water:['pani','paani'],uncertainty:['shayad','shaid'],problem:['masla','maslah','msla'],anger:['bakwas','bakwaas'],request:['meherbani','mehrbani','meharbani']};
const counts=corpus.files[0].stats.predeclared_word_counts;
const lexicon=Object.fromEntries(Object.entries(whitelist).map(([k,ws])=>[k,ws.map(w=>{const n=counts[k]?.[w];if(!/^[a-z]{1,15}$/.test(w)||!Number.isInteger(n)||n<=0)throw Error('unverified token '+w);return {token:w,count:n};})]));
const admission={scope:'whitelisted corpus-supported common-word spelling candidates only; no raw text',license:'CC BY 4.0',source:'https://archive.ics.uci.edu/dataset/458/roman+urdu+data+set',archive_sha256:corpus.archive_sha256,source_file_sha256:corpus.files[0].sha256,source_artifact:15984191619,license_url:'https://creativecommons.org/licenses/by/4.0/',lexicon,raw_corpus_admitted:false,admitted:true,limitations:'Do not assume synonyms or replace words without context; no corpus privacy certification.'};
const clean=all.filter(r=>!quarantined.has(r.id));
const errors=validate(clean),splits=Object.fromEntries(Object.keys(TARGETS).map(k=>[k,clean.filter(r=>r.split===k)]));
const overlaps=[];for(const [i,k] of Object.keys(splits).entries())for(const l of Object.keys(splits).slice(i+1))overlaps.push({from:k,to:l,...compareSplits(splits[k],splits[l])});
const splitCounts=Object.fromEntries(Object.entries(splits).map(([k,v])=>[k,v.length]));
const evidence={counts:splitCounts,errors,overlaps,semanticReviewed:reviewed.length,failureSemanticReviewed:fLedger.length,sourceAdmission:admission.admitted,holdoutSealed:false};
const decision=gate(evidence);
save('semantic-review-ledger',reviewed);save('quarantines',reviewed.filter(r=>r.disposition==='quarantine'));save('failure-review-ledger',fLedger);save('lexicon-admission',admission);
save('quality-gate',{...evidence,...decision,raw_candidates:all.length,retained_candidates:clean.length,accepted_reviews:reviewed.length-quarantined.size,quarantined:quarantined.size,public_holdout_draft:splits.holdout.length,sealed_holdout:0,independent_human_reviews:0,source_commit:'75c467778b66c2519ee589e2425ad8c33736e614',source_admission_scope:admission.scope});
fs.writeFileSync(out+'/candidate-filtered.jsonl',clean.map(r=>JSON.stringify(r)).join('\n')+'\n');
console.log('QUALITY_RESULT',JSON.stringify({raw:all.length,retained:clean.length,counts:splitCounts,reviewed:reviewed.length,accepted:reviewed.length-quarantined.size,quarantined:[...quarantined],failure_semantic_reviewed:fLedger.length,failure_review_outcomes:Object.fromEntries([...new Set(fLedger.map(r=>r.judgment))].sort().map(k=>[k,fLedger.filter(r=>r.judgment===k).length])),lexicon_groups:Object.keys(lexicon).length,lexicon_words:Object.values(lexicon).flat().length,sourceAdmission:admission.admitted,rawCorpusAdmitted:false,errors,nearCandidates:overlaps.reduce((n,r)=>n+r.near_duplicate,0),publicHoldout:splits.holdout.length,sealedHoldout:0,decision}));
