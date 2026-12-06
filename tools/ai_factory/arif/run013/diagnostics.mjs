import crypto from 'node:crypto';
export const DEPTS=['kelectric','kmc','kwsc','sbca','ssgc','sswmb'];
export const normalize=t=>String(t??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/gu,' ');
export const labelKey=r=>[...new Set(r.expected??[])].sort().join('+');
const labelSig=r=>labelKey(r)+'|'+String(r.needs_review);
const hash=t=>crypto.createHash('sha256').update(t).digest('hex').slice(0,20);
const counts=(rs,f)=>{const out=Object.create(null);for(const r of rs){const k=String(f(r));out[k]=(out[k]??0)+1;}return out;};
const pii=/(?:[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b\d{5}[- ]?\d{7}[- ]?\d\b|(?:\+?92[- ]?|0)3\d{2}[- ]?\d{7}\b)/i;
const length=r=>normalize(r.text).split(' ').filter(Boolean).length;
export function auditSplit(rows){
 const groups=new Map();
 let invalid=0,review_contract_violations=0,pii_like=0,over_limit=0,missing_family=0,missing_provenance=0;
 for(const r of rows){
  const key=normalize(r.text);
  if(!key||!Array.isArray(r.expected)||r.expected.some(d=>!DEPTS.includes(d))||new Set(r.expected).size!==r.expected.length||typeof r.needs_review!=='boolean')invalid++;
  if((!r.expected?.length||r.expected.length>2)&&r.needs_review!==true)review_contract_violations++;
  if(pii.test(r.text??''))pii_like++;
  if(length(r)>200)over_limit++;
  if(!r.family)missing_family++;
  if(!r.provenance&&!r.source)missing_provenance++;
  if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);
 }
 const conflicts=[...groups.entries()].filter(([_,a])=>new Set(a.map(labelSig)).size>1);
 return {n:rows.length,unique_normalized:groups.size,duplicate_rows:rows.length-groups.size,conflicting_groups:conflicts.length,conflict_ids:conflicts.slice(0,25).map(([k,a])=>({text_hash:hash(k),labels:[...new Set(a.map(labelSig))]})),invalid,review_contract_violations,pii_like,over_limit,missing_family,missing_provenance,department_mentions:counts(rows.flatMap(r=>r.expected??[]),x=>x),label_sets:counts(rows,labelKey),categories:counts(rows,r=>r.category??'unknown'),sources:counts(rows,r=>r.provenance??r.source??'unknown'),lengths:counts(rows,r=>length(r)<=10?'1-10':length(r)<=25?'11-25':length(r)<=50?'26-50':length(r)<=100?'51-100':'101-200'),punctuation:counts(rows,r=>/[.!?;,\n۔؟]/u.test(r.text)?'punctuated':'no_delimiter')};
}
function shingles(t){
 const w=t.split(' ');const s=new Set();
 if(w.length<5)return s;
 for(let i=0;i+2<w.length;i++)s.add(w.slice(i,i+3).join(' '));
 return s;
}
function similarity(a,b){let n=0;for(const x of a)if(b.has(x))n++;return n/(a.size+b.size-n||1);}
export function compareSplits(train,test){
 const byText=new Map(),byFamily=new Set(),index=new Map(),docs=[];
 for(const r of train){const t=normalize(r.text);if(!t)continue;if(!byText.has(t))byText.set(t,new Set());byText.get(t).add(labelSig(r));if(r.family)byFamily.add(r.family);}
 for(const t of byText.keys()){
  const s=shingles(t),i=docs.length;docs.push({t,s});
  for(const k of s){if(!index.has(k))index.set(k,[]);const a=index.get(k);if(a.length<501)a.push(i);}
 }
 let exact_overlap=0,label_conflicts=0,family_overlap=0,near_duplicate=0,near_searched=0;
 const overlap_ids=[],near_ids=[];
 for(const r of test){const t=normalize(r.text),sig=labelSig(r);if(r.family&&byFamily.has(r.family))family_overlap++;
  if(byText.has(t)){exact_overlap++;const conflict=!byText.get(t).has(sig);if(conflict)label_conflicts++;if(overlap_ids.length<25)overlap_ids.push({hash:hash(t),conflict});continue;}
  const s=shingles(t);if(!s.size)continue;near_searched++;
  const keys=[...s].filter(k=>index.has(k)&&index.get(k).length<=500).sort((a,b)=>index.get(a).length-index.get(b).length||a.localeCompare(b)).slice(0,8);
  const hits=new Map();
  for(const k of keys)for(const i of index.get(k))hits.set(i,(hits.get(i)??0)+1);
  let best=0,bestDoc=null;
  for(const [i] of [...hits].sort((a,b)=>b[1]-a[1]||a[0]-b[0]).slice(0,80)){const d=docs[i];const j=similarity(s,d.s);if(j>best){best=j;bestDoc=d;}}
  if(best>=.70){near_duplicate++;if(near_ids.length<25)near_ids.push({test_hash:hash(t),train_hash:hash(bestDoc.t),similarity:best});}
 }
 return {train_n:train.length,test_n:test.length,exact_overlap,label_conflicts,family_overlap,near_duplicate,near_searched,overlap_ids,near_ids,method:'NFKC exact; bounded token-trigram Jaccard >=0.70; 8 rare keys, cap 500 postings/key and 80 candidates; lexical candidates, not proof of leakage'};
}
export function measure(rows){
 const n=rows.length;if(!n)return null;
 const rate=f=>rows.filter(f).length/n;
 const isExact=r=>labelKey(r)===[...new Set(r.predicted)].sort().join('+');
 const right=r=>r.needs_review?r.review:!r.review&&isExact(r);
 const missed=r=>r.expected.some(d=>!r.predicted.includes(d));
 const extra=r=>r.predicted.some(d=>!r.expected.includes(d));
 const valid=rows.filter(r=>!r.needs_review),mandatory=rows.filter(r=>r.needs_review),auto=rows.filter(r=>!r.review);
 const errors={department_only:0,review_only:0,both:0,correct_both:0,missed_only:0,extra_only:0,missed_and_extra:0};
 for(const r of rows){const e=!isExact(r),v=Boolean(r.review)!==Boolean(r.needs_review);errors[e&&v?'both':e?'department_only':v?'review_only':'correct_both']++;if(missed(r)&&extra(r))errors.missed_and_extra++;else if(missed(r))errors.missed_only++;else if(extra(r))errors.extra_only++;}
 const labels=DEPTS.map(d=>{const tp=rows.filter(r=>r.expected.includes(d)&&r.predicted.includes(d)).length,fp=rows.filter(r=>!r.expected.includes(d)&&r.predicted.includes(d)).length,fn=rows.filter(r=>r.expected.includes(d)&&!r.predicted.includes(d)).length;return {d,tp,fp,fn,precision:tp/(tp+fp||1),recall:tp/(tp+fn||1),f1:2*tp/(2*tp+fp+fn||1)};});
 const t=rows.map(r=>r.ms).filter(Number.isFinite).sort((a,b)=>a-b);
 const sum=k=>labels.reduce((s,r)=>s+r[k],0);
 return {n,exact:rate(isExact),correct_routing:rate(right),missed:rate(missed),false_extra:rate(extra),review_rate:rate(r=>r.review),valid_n:valid.length,mandatory_review_n:mandatory.length,review_sensitivity:mandatory.length?mandatory.filter(r=>r.review).length/mandatory.length:null,unsafe_auto_count:mandatory.filter(r=>!r.review).length,false_review_rate:valid.length?valid.filter(r=>r.review).length/valid.length:null,valid_coverage:valid.length?valid.filter(r=>!r.review).length/valid.length:null,auto_accuracy:auto.length?auto.filter(r=>!r.needs_review&&isExact(r)).length/auto.length:null,macro_f1:sum('f1')/DEPTS.length,micro_f1:2*sum('tp')/(2*sum('tp')+sum('fp')+sum('fn')||1),mean_ms:t.length?t.reduce((s,x)=>s+x,0)/t.length:null,p50_ms:t.length?t[Math.ceil(.5*t.length)-1]:null,p95_ms:t.length?t[Math.ceil(.95*t.length)-1]:null,errors,labels};
}
export function activeSpans(r){return (r.spans??[]).filter(s=>s.status==='affirmed'&&s.department).map(s=>s.text);}
export function guardDecision(text,labels,guard){const g=guard(text,labels);return {predicted:[...labels].sort(),review:labels.length===0||labels.length>2||g.hold,guard_reason:g.reason??null};}
export function slices(rows){
 const group=f=>Object.fromEntries([...new Set(rows.map(f))].sort().map(k=>[k,measure(rows.filter(r=>f(r)===k))]));
 return {overall:measure(rows),single:measure(rows.filter(r=>r.expected.length===1&&!r.needs_review)),dual:measure(rows.filter(r=>r.expected.length===2&&!r.needs_review)),mandatory:measure(rows.filter(r=>r.needs_review)),categories:group(r=>r.category??'unknown'),pairs:group(r=>r.expected.length===2?labelKey(r):'other'),lengths:group(r=>length(r)<=10?'1-10':length(r)<=25?'11-25':length(r)<=50?'26-50':length(r)<=100?'51-100':'101-200'),punctuation:group(r=>/[.!?;,\n۔؟]/u.test(r.text)?'punctuated':'no_delimiter')};
}
