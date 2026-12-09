import fs from 'node:fs';
import {evaluatePolicy as oldPolicy} from './baseline/tools/ai_factory/run007/run010-policy.mjs';
import {evaluatePolicy as newPolicy} from './archive/tools/ai_factory/run007/run010-policy.mjs';
import {clausePolicy} from './run009_clause_policy.mjs';
const dir=process.env.RUN009_ARCHIVE, out='run009-repair-output';
const base=JSON.parse(fs.readFileSync(dir+'/regularized.json','utf8')),trained=JSON.parse(fs.readFileSync(out+'/retrained.json','utf8'));
const read=p=>fs.readFileSync(p,'utf8').trim().split('\n').map(JSON.parse);
const r=(text,expected,category,needs_review=false)=>({text,expected:expected.split('+').filter(Boolean),category,needs_review});
const manual=[
r('humare ghar ke samne wali road toti hoi hi brish ka pani sara jama howa va hai guzarne tak mein mushkil hoti hai','kmc','road-rain'),
r('humare ghar ke samne wali road toti hoi hi brish ka pani sara jama howa va hai guzarne tak mein mushkil hoti hai jub koyi mar jaega phir thek karoge','kmc','road-rain'),
r('light nhi aarahi na hi gas aarahi hai','kelectric+ssgc','negation'),
r('light nhi aarahi na hi gas aarahi hai or road bhi tooti hoi hia','','three',true),
r('Meri walida ki tabiyat theek nahi rehti aur ghar mein chotay bachay bhi hain. Hum roz subah jaldi uth kar baltian aur bartan tayar rakhte hain lekin nal kholne par kuch dair hawa nikalti hai aur uske baad bilkul khamoshi ho jati hai. Hamare parosiyon ka bhi yahi haal hai. Ghar ki tanki aur motor dono check karwa chukay hain un mein koi kharabi nahi nikli. Ab roz bahar se pani khareedna hamare bas ki baat nahi rahi.','kwsc','implicit-water'),
r('Pehle hamare ghar ke nal se bilkul saaf pani nikalta tha lekin ab jab bhi supply ka waqt hota hai shuru mein peelay rang ka pani aata hai aur kuch dair baad us mein ajeeb si boo mehsoos hoti hai. Humne apni tanki bhi saaf karwai aur ghar ki andar wali pipe bhi check karwai magar koi farq nahi para. Samne walay teen gharon mein bhi yahi shikayat hai. Humein shak hai ke supply mein kahin gandagi mil rahi hai. Pani ka sample le kar asal masla maloom karen.','kwsc','water-quality'),
r('kal gas band thi ab aa rahi hai','','resolved',true),
r('meter kharab hai','','ambiguous',true),
r('hi','','invalid',true),r('n','','invalid',true),r('L','','invalid',true),
r('light ni arhi','kelectric','control'),r('gas nhi aarahi','ssgc','control'),r('pani ni arha','kwsc','control'),
r('road toot gayi hai aur sewer line bhi choke hai','kmc+kwsc','control'),
r('light nahi aa rahi magar gas aa rahi hai','kelectric','control'),
r('building humari girne wali hai','sbca','control'),
r('kachra gali mein jama hai','sswmb','control'),
r('light nahi aa rahi jis ki wajah se ghar mein pani ki motor band hai','kelectric','causal')
];
const suites={manual,stress:read(out+'/stress.jsonl'),historic:read(dir+'/historical.jsonl'),fresh:read(dir+'/fresh.jsonl'),safety:read(dir+'/safety.jsonl')};
const variants=[['frozen',oldPolicy,base],['repair_only',newPolicy,base],['repair_retrained',newPolicy,trained],['clause_retrained',clausePolicy,trained]];
const key=ds=>[...new Set(ds)].sort().join('+');
function run(rows,fn,m){
 const result={n:rows.length,correct:0,wrong:0,false_review:0,missed_review:0,single:{n:0,correct:0},dual:{n:0,correct:0},review:{n:0,correct:0},pairs:{},depts:{},categories:{}};
 let failures=[];
 for(const row of rows){
  const goldReview=row.needs_review||!row.expected.length||row.expected.length>2;
  const p=fn(row.text,m,{}), bucket=goldReview?'review':row.expected.length===1?'single':'dual';
  const ok=goldReview?!!p.review:!p.review&&key(p.predicted)===key(row.expected);
  result.correct+=+ok;result[bucket].n++;result[bucket].correct+=+ok;
  if(!ok){if(goldReview)result.missed_review++;else if(p.review)result.false_review++;else result.wrong++;failures.push({category:row.category,expected:row.expected,expectedReview:goldReview,predicted:p.predicted,review:p.review});}
  if(bucket==='dual'||bucket==='single'){const map=bucket==='dual'?result.pairs:result.depts;const k=key(row.expected);const a=map[k]??={n:0,correct:0};a.n++;a.correct+=+ok;}
  const c=result.categories[row.category??'other']??={n:0,correct:0};c.n++;c.correct+=+ok;
 }
 return {metrics:result,failures};
}
const report={research_only:true,variants:{}};
for(const [name,fn,m] of variants){
 const results={};for(const [suite,rows] of Object.entries(suites)){const v=run(rows,fn,m);results[suite]=v.metrics;fs.writeFileSync(out+'/'+name+'-'+suite+'-failures.json',JSON.stringify(v.failures,null,2));}
 report.variants[name]=results;
 console.log('REPAIR_METRICS '+JSON.stringify({name,suites:Object.fromEntries(Object.entries(results).map(([k,x])=>[k,{n:x.n,correct:x.correct,wrong:x.wrong,false_review:x.false_review,missed_review:x.missed_review,single:x.single,dual:x.dual,review:x.review}]))}));
 console.log('REPAIR_MANUAL '+JSON.stringify({name,rows:manual.map(row=>{const p=fn(row.text,m,{});return {category:row.category,expected:row.expected,expectedReview:row.needs_review,predicted:p.predicted,review:p.review}})}));
 console.log('REPAIR_STRESS_PAIRS '+JSON.stringify({name,pairs:results.stress.pairs,depts:results.stress.depts}));
}
fs.writeFileSync(out+'/evaluation.json',JSON.stringify(report,null,2));
