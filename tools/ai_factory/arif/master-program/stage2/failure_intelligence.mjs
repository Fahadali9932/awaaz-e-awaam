import fs from 'node:fs';
import crypto from 'node:crypto';
import {normalize,measure} from '../../run013/diagnostics.mjs';
import {buildStudy} from '../../run014/dataset.mjs';
import {evaluatePolicy} from '../../../run007/run010-policy.mjs';
import {assessComplaintDraft} from '../../../../../supabase/functions/_shared/v11-engine.ts';
import {applyV30_1RoutingGuard} from '../../../run007/v30_1-routing-guard.ts';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),rows=p=>fs.readFileSync(p,'utf8').split(/\r?\n/).filter(x=>x.trim()).map(JSON.parse),sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const OUT='master-stage2ab-output';fs.mkdirSync(OUT,{recursive:true});
const sources={validation_legacy:rows('frozen/run010/selection.jsonl'),validation_narrative:rows('frozen/run011/validation.jsonl'),validation_new:buildStudy().rows.filter(r=>r.split==='validation')};
const frozen=read('frozen/run014/data-manifest.json');
for(const [n,a] of Object.entries(sources))if(sha(a.map(r=>JSON.stringify(r)).join('\n')+'\n')!==frozen.hashes[n])throw Error('validation hash mismatch '+n);
const sample=read('master-stage2-output/failure-audit-200.json');
if(sample.length!==200)throw Error('expected original 200 failures');
const model=read('frozen/run010/regularized.json'),cfg=read('frozen/run010/run010-selected-policy.json');
if(model.sha256_checksum!=='42193be4d8a4127408225adf6b6388ce810475499219bf9c6d32482882554a4a'||cfg.name!=='clause_strict'||cfg.minProb!==.65)throw Error('baseline mismatch');
const equal=(a,b)=>[...a].sort().join('+')===[...b].sort().join('+');
const lex={
 causal:/\b(?:ki waj[ah]+ se|ki waja se|kyun ke|kyunke|is sabab|isi se|jis ki wajah|is liye|isliye|due to|because|as a result)\b/i,
 explicitIndependent:/\b(?:alag se|iske ilawa|is ke ilawa|doosra|dusra|doosri|separate|independent|also)\b/i,
 resolved:/\b(?:hal ho chuk[ai]|theek ho (?:gay[ai]|chuk[ai])|repair ho (?:gay[ai]|chuk[ai])|ab theek|pehle|purana|resolved)\b/i,
 denial:/\b(?:ghalat (?:hai|thi)|afwah|koi (?:masla|issue|shikayat|problem) nahi|masla nahi hai|supply theek)\b/i,
 uncertain:/\b(?:shayad|shaid|pata nahi|maloom nahi|yaqeen nahi|confirm nahi|tasdeeq nahi|maybe|unclear)\b/i,
 private:/\b(?:private|apni motor|ghar ki motor|personal|cylinder|kiraye|landlord|personal wiring|apna pump)\b/i,
 unknownOwner:/\b(?:cantonment|society|owner|authority|TMC|DMC|zimmedar kaun)\b/i,
 noisy:/\b(?:bakwas|lanat|beghairat|ghatiya|zaleel|government|hukumat|sarkar)\b/i,
 spelling:/\b(?:nhi|nhin|bijlee|paani|bht|msla|waja|khrab|thk|shaid|gatar|koora)\b/i
};
const pii=/(?:[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b\d{5}[- ]?\d{7}[- ]?\d\b|(?:\+?92[- ]?|0)3\d{2}[- ]?\d{7}\b)/i;
function original(text){const u=assessComplaintDraft(text,model),p=u.prediction??{};return {state:u.state,reviewReason:p.reviewReason??null,raw:p.rawProbabilities??{},suppressed:p.suppressedDepartments??[],ml:p.mlSelectedDepartments??[],clause:p.clauseSelectedDepartments??[],rule:p.ruleSelectedDepartments??[]};}
function analyze(s){
 const idx=Number(s.id.slice(s.source.length+1)),r=sources[s.source]?.[idx];
 if(!r||sha(normalize(r.text))!==s.text_sha256)throw Error('sample mismatch '+s.id);
 const p=evaluatePolicy(r.text,model,cfg);
 if(!equal(p.predicted,s.predicted)||p.review!==s.review||!equal(r.expected,s.expected)||r.needs_review!==s.needs_review)throw Error('baseline replay mismatch '+s.id);
 const raw=original(r.text),rank=Object.entries(raw.raw).filter(([,v])=>Number.isFinite(v)).sort((a,b)=>b[1]-a[1]);
 const goldGuard=applyV30_1RoutingGuard(r.text,r.expected),predGuard=applyV30_1RoutingGuard(r.text,p.predicted);
 const goldActive=(r.spans??[]).filter(x=>x.status==='affirmed'&&x.department);
 const goldSet=[...new Set(goldActive.map(x=>x.department))];
 const annotated=Array.isArray(r.spans)&&r.spans.length>0;
 const evidence=Object.fromEntries(Object.entries(lex).map(([k,v])=>[k,v.test(r.text)]));
 const issues=[];
 if(annotated&&!equal(goldSet,r.expected))issues.push('gold_active_span_label_mismatch');
 if(annotated&&r.spans.some(x=>r.text.slice(x.start,x.end)!==x.text))issues.push('span_offset_mismatch');
 if(annotated&&r.spans.some(x=>x.status==='resolved'&&/\b(?:koi|baghair)\b.*\b(?:nahi|nhi)\b|\bband nahi hai\b/iu.test(x.text)))issues.push('possible_resolved_vs_negated');
 if(r.expected.length>2&&!r.needs_review)issues.push('review_contract');
 if(!r.expected.length&&!r.needs_review)issues.push('review_contract');
 const exact=equal(p.predicted,r.expected);
 const rankedTop=rank.slice(0,r.expected.length).map(x=>x[0]);
 const oracleAvailable=annotated&&goldActive.length>0&&!r.needs_review;
 let oracle=null;
 if(oracleAvailable){
  const q=evaluatePolicy(goldActive.map(s=>s.text).join('. '),model,cfg);
  const union=[...new Set(goldActive.flatMap(s=>evaluatePolicy(s.text,model,cfg).predicted))].sort();
  oracle={joined_exact:equal(q.predicted,r.expected),joined_review:q.review,separate_union_exact:equal(union,r.expected),separate_union:union};
 }
 const mechanisms=[];
 if(r.needs_review&&!p.review)mechanisms.push('unsafe_auto');
 if(!r.needs_review&&p.review&&exact)mechanisms.push('correct_labels_held');
 if(!r.needs_review&&p.review&&!exact)mechanisms.push('wrong_labels_and_hold');
 if(!r.needs_review&&p.review&&goldGuard.hold)mechanisms.push('guard_holds_gold_labels');
 if(r.expected.length>0&&rank.length>=r.expected.length&&equal(rankedTop,r.expected)&&!exact)mechanisms.push('rank_correct_cardinality_or_selection');
 if(r.expected.length>0&&rank.length>=r.expected.length&&!equal(rankedTop,r.expected)&&!exact)mechanisms.push('rank_not_correct');
 if(oracle?.joined_exact||oracle?.separate_union_exact)mechanisms.push('gold_span_extraction_rescues_label_set');
 if(annotated&&s.extra.some(d=>r.spans.some(x=>x.department===d&&x.status!=='affirmed')))mechanisms.push('extra_label_in_nonactive_span');
 if(s.missing.some(d=>raw.suppressed.includes(d)))mechanisms.push('missing_label_was_suppressed');
 return {id:s.id,source:s.source,category:s.category,failure_type:s.failure_type,expected:s.expected,predicted:s.predicted,missing:s.missing,extra:s.extra,needs_review:s.needs_review,review:s.review,exact,annotated,words:r.text.trim().split(/\s+/u).length,has_punctuation:/[.!?,;]/u.test(r.text),cues:evidence,gold_guard_hold:goldGuard.hold,pred_guard_hold:predGuard.hold,review_reason:raw.reviewReason,rank_top:rank.slice(0,3).map(([d,v])=>({d,v})),mechanisms,annotation_flags:issues,oracle,semantic_adjudication:'automated diagnostic hypotheses only; no human review'};
}
const a=sample.map(analyze),count=(rs,fn)=>Object.fromEntries([...new Set(rs.flatMap(fn))].sort().map(k=>[k,rs.filter(x=>fn(x).includes(k)).length]));
const summary={n:a.length,by_source:count(a,r=>[r.source]),types:count(a,r=>[r.failure_type]),mechanisms:count(a,r=>r.mechanisms),cues:count(a,r=>Object.keys(r.cues).filter(k=>r.cues[k])),annotation_flags:count(a,r=>r.annotation_flags),annotated:a.filter(r=>r.annotated).length,oracle_n:a.filter(r=>r.oracle).length,oracle_joined_exact:a.filter(r=>r.oracle?.joined_exact).length,oracle_separate_exact:a.filter(r=>r.oracle?.separate_union_exact).length,semantic_review_completed:0,limitations:['Lexical cues not verified cause of error.','Oracle uses gold spans for diagnosis only.','No relabeling, no regression inspection.','Old data may contain annotation errors.']};
fs.writeFileSync(OUT+'/failure-diagnostics-200.json',JSON.stringify(a,null,2)+'\n');fs.writeFileSync(OUT+'/failure-diagnostic-summary.json',JSON.stringify(summary,null,2)+'\n');
console.log('FAILURE_INTELLIGENCE',JSON.stringify(summary));
// Provide a bounded directly inspectable sample, only rows from known synthetic narrative/Run014 generators.
// Avoid exporting legacy text or PII-like strings; each example is bounded and identified for adjudication.
const shown=new Set();for(const r of a){
 if(!['validation_narrative','validation_new'].includes(r.source))continue;
 const k=r.failure_type+'|'+r.category;if(shown.has(k))continue;shown.add(k);
 const source=sources[r.source][Number(r.id.slice(r.source.length+1))];
 if(pii.test(source.text))continue;
 console.log('SYNTHETIC_REVIEW_CASE',JSON.stringify({id:r.id,text:source.text.slice(0,1200),expected:r.expected,predicted:r.predicted,review:r.review,needs_review:r.needs_review,category:r.category,mechanisms:r.mechanisms,flags:r.annotation_flags}));
 if(shown.size>=24)break;
}
