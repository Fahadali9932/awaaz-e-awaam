// ARIF v0.1 research-only integrity gate; not a production routing module.
const departments=new Set(['kmc','kwsc','kelectric','ssgc','sswmb','sbca']);
const splits=new Set(['train','validation','regression','holdout']);
const provenance=new Set(['synthetic','ai-authored','human-authored','human-reviewed']);
const nonempty=x=>typeof x==='string'&&x.trim().length>0;
const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}_]+/gu,' ').trim();
const pii=/(?:[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b\d{5}[- ]?\d{7}[- ]?\d\b|(?:\+?92[- ]?|0)3\d{2}[- ]?\d{7}\b)/i;
export function auditDataset(rows){
 const errors=[],ids=new Set(),texts=new Map(),families=new Map(),seenSplits=new Set();
 if(!Array.isArray(rows)||!rows.length)return ['empty or invalid dataset'];
 for(const [i,r] of rows.entries()){
  if(!r||typeof r!=='object'){errors.push('invalid record '+i);continue;}
  const tag='row '+i+': ';
  if(!nonempty(r.id))errors.push(tag+'missing id');
  else if(ids.has(r.id))errors.push(tag+'duplicate id');
  else ids.add(r.id);
  if(!splits.has(r.split))errors.push(tag+'invalid split');
  else seenSplits.add(r.split);
  if(!provenance.has(r.provenance))errors.push(tag+'invalid provenance');
  if(!nonempty(r.family))errors.push(tag+'missing family');
  else if(families.has(r.family)&&families.get(r.family)!==r.split)errors.push(tag+'family overlap');
  else families.set(r.family,r.split);
  if(!nonempty(r.text))errors.push(tag+'missing text');
  else {
   const n=normalize(r.text);
   if(!n)errors.push(tag+'empty normalized text');
   else if(texts.has(n))errors.push(tag+(texts.get(n)===r.split?'duplicate normalized text':'text overlap'));
   else texts.set(n,r.split);
   if(r.text.trim().split(/\s+/u).length>200)errors.push(tag+'word limit exceeded');
   if(pii.test(r.text))errors.push(tag+'PII-like pattern requires manual inspection');
  }
  if(!Array.isArray(r.expected)||r.expected.some(d=>!departments.has(d))||new Set(r.expected).size!==r.expected.length)errors.push(tag+'invalid department set');
  else if((r.expected.length===0||r.expected.length>2)&&r.needs_review!==true)errors.push(tag+'review required');
  if(typeof r.needs_review!=='boolean')errors.push(tag+'missing review boolean');
 }
 for(const split of ['train','validation'])if(!seenSplits.has(split))errors.push('missing '+split+' split');
 if(!seenSplits.has('regression')&&!seenSplits.has('holdout'))errors.push('missing evaluation split');
 return errors;
}
export function assessCandidate(evidence){
 const reasons=[],e=evidence??{};
 if(e.selectionSplit!=='validation')reasons.push('selection must use validation');
 if(e.datasetAudited!==true)reasons.push('dataset audit required');
 if(e.productionPromotion!==false)reasons.push('production promotion forbidden');
 if(typeof e.independentHumanHoldout!=='boolean')reasons.push('human holdout status required');
 let improved=false;
 for(const k of ['single','dual','causal','reviewSafety','correctRouting','meanMs','p95Ms']){
  const a=e.baseline?.[k],b=e.candidate?.[k],latency=k.endsWith('Ms');
  const valid=v=>typeof v==='number'&&Number.isFinite(v)&&(latency?v>0:v>=0&&v<=1);
  if(!valid(a)||!valid(b)){reasons.push('missing or invalid '+k);continue;}
  if(latency?b>a:b<a)reasons.push('regression: '+k);
  if(latency?b<a:b>a)improved=true;
 }
 if(!improved)reasons.push('no measured improvement');
 return {eligible:reasons.length===0,productionPromotion:false,independentHumanHoldout:e.independentHumanHoldout===true,reasons};
}
