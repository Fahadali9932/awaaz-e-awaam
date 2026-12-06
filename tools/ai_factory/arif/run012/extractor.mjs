// Research-only compact sparse Naive Bayes heads and clause-level extraction.
const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/gu,' ').trim();
export function segment(text){
 const out=[];let start=0;
 const emit=(end)=>{let a=start,b=end;while(a<b&&/\s/u.test(text[a]))a++;while(b>a&&/\s/u.test(text[b-1]))b--;if(b>a)out.push({start:a,end:b,text:text.slice(a,b)});};
 const re=/[.!?;,\n۔؟]+|\b(?:aur suno|is ke ilawa|iske ilawa|alag se|doosra masla|dusra masla|and also)\b/giu;
 for(const m of text.matchAll(re)){emit(m.index);start=m.index+m[0].length;}
 emit(text.length);return out;
}
export function trainingSegments(rows){
 const out=[];
 for(const r of rows.filter(r=>r.split==='train')){
  for(const s of segment(r.text)){
   const hits=r.spans.filter(p=>p.start<s.end&&p.end>s.start);
   const roles=[...new Set(hits.map(p=>p.status))];
   const ds=[...new Set(hits.map(p=>p.department).filter(Boolean))];
   if(roles.length>1||ds.length>1)continue;
   out.push({text:s.text,role:roles[0]??'context',department:ds[0]??null});
  }
  // Explicit span supervision supplements actual segmented text.
  for(const s of r.spans)out.push({text:s.text,role:s.status,department:s.department});
 }
 return out;
}
function features(text){
 const n=normalize(text),w=n.split(' ').filter(Boolean),f=new Map();
 const add=(x,k)=>f.set(x,k);
 for(let i=0;i<w.length;i++){add('w:'+w[i],1.5);if(i+1<w.length)add('b:'+w[i]+' '+w[i+1],1.1);}
 for(const t of w){const padded='^'+t+'$';for(let k=3;k<=4;k++)for(let i=0;i+k<=padded.length;i++)add('c:'+padded.slice(i,i+k),.35);}
 return f;
}
export function fitTextHead(examples){
 const groups=new Map(),vocab=new Set();
 for(const r of examples){
  if(!r.label||!r.text)continue;
  if(!groups.has(r.label))groups.set(r.label,{label:r.label,docs:0,total:0,counts:Object.create(null)});
  const c=groups.get(r.label);c.docs++;
  const weight=r.weight??1;
  for(const [f,k] of features(r.text)){vocab.add(f);c.counts[f]=(c.counts[f]??0)+k*weight;c.total+=k*weight;}
 }
 if(groups.size<2)throw Error('at least two labels required');
 return {classes:[...groups.values()].sort((a,b)=>a.label.localeCompare(b.label)),vocab:[...vocab].sort(),alpha:.5};
}
const prepared=new WeakMap();
export function predictHead(model,text){
 let p=prepared.get(model);
 if(!p){p=new Set(model.vocab);prepared.set(model,p);}
 const f=[...features(text)].filter(([k])=>p.has(k));
 const scores=model.classes.map(c=>{
  let score=0,weight=0;
  const denom=c.total+model.alpha*p.size;
  for(const [k,v] of f){score+=v*Math.log(((c.counts[k]??0)+model.alpha)/denom);weight+=v;}
  // Geometric mean prevents arbitrary long spans causing overconfidence.
  return {label:c.label,score:weight?score/weight:0};
 });
 const top=Math.max(...scores.map(x=>x.score)),values=scores.map(x=>({...x,value:Math.exp((x.score-top)*8)})),sum=values.reduce((a,b)=>a+b.value,0);
 return values.map(x=>({label:x.label,prob:x.value/sum})).sort((a,b)=>b.prob-a.prob||a.label.localeCompare(b.label));
}
const explicitNegated=/\b(?:yeh kehna ghalat hai ke|ye kehna ghalat hai ke|koi\s+(?:masla|issue|complaint|shikayat|khilaf warzi)\s+nahi|(?:supply|line|pani|bijli|gas|light)\s+(?:ab\s+)?(?:bilkul\s+)?theek\s+(?:hai|chal)|band\s+nahi\s+hai)\b/i;
const explicitResolved=/\b(?:hal ho gaya|hal ho chuka|theek kar di|theek kar diya|durust ho (?:gaya|chuka)|repair ho gaya|uthaya ja (?:chuka|gaya)|marammat mukammal|bhar diya gaya)\b/i;
const explicitUncertain=/\b(?:pata nahi|maloom nahi|confirm nahi|yaqeen nahi|shayad|tafseel abhi nahi)\b/i;
const explicitCause=/\b(?:usi\b.{0,45}\b(?:ki wajah se|se)|(?:na hone|na milne)\s+(?:ki wajah se|ke sabab|se)|(?:ke sabab|ki wajah se|due to|because of))\b/i;
export function extractRoute(text,opts){
 const predicted=new Set(),spans=[];let review=false,seenActive=false;
 for(const s of segment(text)){
  const n=normalize(s.text),scores=opts.role(s.text),top=scores[0];
  let role=top?.label??'uncertain';
  if(opts.useRules){
   if(explicitUncertain.test(n))role='uncertain';
   else if(explicitNegated.test(n))role='negated';
   else if(explicitResolved.test(n))role='resolved';
   else if(seenActive&&explicitCause.test(n))role='consequence';
  }
  // Do not confuse a low-confidence label with confirmed context.
  if(role==='uncertain'){review=true;spans.push({...s,role});continue;}
  if(role!=='affirmed'){spans.push({...s,role});continue;}
  if(top.prob<opts.roleMin){review=true;spans.push({...s,role:'uncertain'});continue;}
  const d=opts.dept(s.text);
  const ds=(d.predicted??[]).filter(x=>['kmc','kwsc','kelectric','ssgc','sswmb','sbca'].includes(x));
  for(const x of ds)predicted.add(x);
  if(ds.length!==1||d.review||d.confidence<opts.deptMin)review=true;
  seenActive ||= ds.length>0;
  spans.push({...s,role,departments:ds,confidence:d.confidence});
 }
 const ds=[...predicted].sort();
 return {predicted:ds,review:review||ds.length===0||ds.length>2,spans};
}
