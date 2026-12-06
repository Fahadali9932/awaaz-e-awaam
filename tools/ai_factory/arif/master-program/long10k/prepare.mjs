import fs from 'node:fs';
import crypto from 'node:crypto';
import {normalize,auditSplit,compareSplits} from '../../run013/diagnostics.mjs';
import {validate} from '../stage2/audit.mjs';
const D={e:'kelectric',r:'kmc',w:'kwsc',g:'ssgc',s:'sswmb',b:'sbca'},ds=Object.keys(D);
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),rows=p=>fs.readFileSync(p,'utf8').split(/\r?\n/).filter(s=>s.trim()).map(JSON.parse);
const lines=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8').split(/\r?\n/).filter(s=>s.trim()&&!s.startsWith('#')).map(s=>s.split('|'));
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const out='long10k-input';fs.mkdirSync(out,{recursive:true});
const save=(n,x)=>fs.writeFileSync(out+'/'+n+'.json',JSON.stringify(x,null,2)+'\n');
const dump=(n,x)=>fs.writeFileSync(out+'/'+n+'.jsonl',x.map(r=>JSON.stringify(r)).join('\n')+'\n');
const stage2=Object.fromEntries(['train','validation','calibration','safety'].map(n=>[n,rows('frozen/stage2/'+n+'.jsonl')]));
const prior=[...Object.values(stage2).flat(),...rows('frozen/challenge/challenge.jsonl'),...rows('frozen/targeted/targeted-input/fresh.jsonl'),...rows('targeted-input/train.jsonl'),...rows('targeted-input/calibration.jsonl'),...['train','selection','historical','fresh','safety'].flatMap(n=>rows('frozen/run010/'+n+'.jsonl'))];
const seen=new Set(prior.map(r=>normalize(r.text)));
const hold=read('tools/ai_factory/arif/master-program/stage2/holdout-commitment.json'),packed=Buffer.from(hold.fingerprints_base64,'base64');
const fps=new Set(Array.from({length:packed.length/8},(_,i)=>packed.subarray(i*8,i*8+8).toString('hex')));
if(packed.length!==4800||fps.size!==600||sha([...fps].join('\n'))!==hold.hash_manifest_sha256)throw Error('sealed commitment mismatch');
const fp=t=>sha(hold.fingerprint_salt+'|'+t.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}_]+/gu,' ').trim()).slice(0,16);
const roots=[...lines('../stage2/expansion-train-roots.txt'),...lines('../stage2/expansion-dev-cal-roots.txt')].filter(x=>['train','calibration'].includes(x[0])).map(([split,id,d,text])=>({split,id,d,text}));
roots.push(...lines('./roots.txt').map(([split,d,id,text])=>({split,id,d,text})));
const cause=lines('../stage2/expansion-causal-roots.txt').filter(x=>['train','calibration'].includes(x[0])).map(([split,id,d,text,ed,effect])=>({split,id,d,text,ed,effect}));
cause.push(...lines('./test-causal.txt').map(([split,d,id,text,ed,effect])=>({split,id,d,text,ed,effect})));
const review=lines('../targeted/review-roots.txt').filter(x=>['train','calibration'].includes(x[0])).map(([split,role,text],i)=>({split,role,text,id:'lr-'+i}));
const testReview=[
 ['uncertain','pichli raat mere room mein light flicker hui lekin pados ki supply aur main meter ki reading nahi dekhi private switch bhi purana hai'],
 ['uncertain','chhat pe tanki ka level kam hai supply board ke direct nal ko check nahi kia private float bhi atak sakta hai'],
 ['uncertain','bazaar ki side pipe se boo aati hai sewer hai gas hai ya koi private drain identify nahi kia'],
 ['uncertain','building ke corner ka plaster niche aya andar ki structural halat kisi engineer ne check nahi ki'],
 ['uncertain','gali ka rasta kharab suna hai society municipality ya kisi aur authority ke under hai yeh confirm nahi'],
 ['uncertain','public stop ke paas do boriyan hain maal ki delivery hai ya garbage ka missed pickup koi nahi janta'],
 ['uncertain','chulhay par flame low hai company inlet pressure aur cylinder ya private regulator dono check nahi hue'],
 ['uncertain','khamba par latakti cable ka provider maloom nahi electric aur internet cable ki pehchan nahi hui'],
 ['uncertain','washroom mein pani wapas aaya magar public sewer chamber inspect nahi kia ghar ki pipe ho sakti hai'],
 ['uncertain','saamne wale makaan ke plan ke bare mein suni sunai baat hai approval record mere paas nahi'],
 ['uncertain','baarish ke baad geela spot mila pani board ki line hai ya roof ka private runoff dekh nahi saka'],
 ['uncertain','kisi ne forwarded message mein supply band likha provider aur actual location nahi batayi'],
 ['context','mere private fridge ki door seal loose hai warranty service chahiye meter input normal hai'],
 ['context','personal room ka ceiling fan bearing jam hai bijli company ki supply theek chal rahi hai'],
 ['context','private bathroom ka shower handle toot gaya public water supply normal hai'],
 ['context','mobile repair ki shop ne wrong battery lagayi refund nahi de rhi'],
 ['context','college portal ki fee receipt missing hai academic office ko application deni hai'],
 ['context','private cylinder delivery ka advance wapas nahi mila SSGC network ka issue nahi'],
 ['context','internet package renew hone ke bawajood private router login nahi karta'],
 ['context','private landlord ne room ka paint nahi karwaya supporting structure ka fault report nahi'],
 ['context','mere private washing machine ka timer broken hai meter aur supply normal hain'],
 ['context','private mechanic ne bike ki service ke paise zyada liye'],
 ['context','personal courier package galat branch chala gaya hai'],
 ['context','private online order par refund pending hai']
];
review.push(...testReview.map(([role,text],i)=>({split:'test',role,text,id:'lr-test-'+i})));
const ctx=lines('./narratives.txt').map(([split,role,text],i)=>({split,role,text,id:'ln-'+i}));
const rootsBy=new Map();
for(const r of [...roots,...cause,...review,...ctx]){
 const key=normalize(r.text);
 if(rootsBy.has(key)&&rootsBy.get(key)!==r.split)throw Error('source root crossing '+r.id);
 rootsBy.set(key,r.split);
}
let state=1062026;function rand(n){state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)%n;}
function pick(a){if(!a.length)throw Error('empty source bank');return a[rand(a.length)];}
const shuf=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=rand(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;};
const pairs=ds.flatMap((d,i)=>ds.slice(i+1).map(e=>[d,e]));
const comb=(v,k)=>k===0?[[]]:v.flatMap((x,i)=>comb(v.slice(i+1),k-1).map(a=>[x,...a]));
const sp=(d,status,text,id=null,root=null)=>({d,status,text,id,root});
const act=r=>sp(r.d,'affirmed',r.text,r.id);
const cx=r=>sp('n','context',typeof r==='string'?r:r.text);
const vocab={
 train:{link:[' aur doosri taraf ',' phir ek aur baat ',' is ke ilawa ',' isi report mein ',' alag jagah ',' aur ',' ','; '],neg:['yeh khabar ghalat hai ke ','logon ki afwah thi ke ','is baat ki tardeed kar raha hun ke '],negEnd:[' is mein koi haqeeqat nahi',' asal mein aisa fault nahi hai',' inspection mein yeh baat jhooti nikli'],res:['pehle complaint yeh thi ke ','purani report mein tha ke ','pichli dafa masla tha ke '],resEnd:[' magar repair ho gaya ab fault nahi',' ab ye baat solve hai',' lekin ab service restore ho chuki'],cause:[' isi wajah se ',' natijatan ',' jis ke sabab '],reverse:[' kyun ke ',' iski asal wajah yeh hai ke ']},
 calibration:{link:[' is ke saath ',' agli observation ',' aur bhi ',' . ',' '],neg:['yeh kehna durust nahi ke ','staff ne tardeed ki ke '],negEnd:[' ab aisa issue confirm nahi hua',' ye report ghalat sabit hui'],res:['pichlay record mein tha ke ','old report yeh thi ke '],resEnd:[' lekin ab purana fault theek hai',' kaam mukammal ho chuka hai'],cause:[' is ka natija yeh hua ke ',' is fault ki wajah se '],reverse:[' sabab yeh hai ke ',' iski wajah yeh thi ke ']},
 test:{link:[' phir meri agli observation ye hai ',' isi dauran ek aur issue ',' ek alag jagah ki baat ',' saath wali report mein ',' aur ',' ',' . '],neg:['pehle afwah sunne ko mili ke ','is allegation ko durust mat samajhna ke ','ek bande ne daawa kia ke '],negEnd:[' magar check karne par ye ilzam jhoota nikla',' staff ne dekha to aisi kharabi mili hi nahi',' main is baat ka inkar kar raha hun'],res:['band ho chuki purani file mein likha tha ke ','pichle haftay ka ab resolved masla tha ke ','sirf history bata raha hun ke '],resEnd:[' is par kaam ho gaya aur ab theek chal raha hai',' woh purani kharabi door ho chuki hai',' ab us fault ki complaint nahi hai'],cause:[' isi ka asar yeh para ke ',' bunyadi kharabi ki wajah se ',' tabhi to '],reverse:[' asal sabab dekho ',' ye is liye hua kyun ke ']}
};
const replace=t=>t.replace(/\bbijli\b/gi,'bjli').replace(/\bpani\b/gi,'paani').replace(/\bnahi\b/gi,'nhi').replace(/\btheek\b/gi,'thik').replace(/\bmein\b/gi,'me').replace(/\bgali\b/gi,'gli').replace(/\bmasla\b/gi,'msla').replace(/\bchuka\b/gi,'chka');
const all={},excluded={};
const quota={dual:3000,multi_3:1600,multi_4:400,multi_5:200,multi_6:200,causal_plus_independent:1200,causal_only:800,negated:800,resolved:800,same_department:600,active_uncertain:200,uncertain_two:100,no_active:100};
if(Object.values(quota).reduce((a,b)=>a+b,0)!==10000)throw Error('quota');
function add(split,category,issueBlocks,i){
 const words=t=>t.trim().split(/\s+/u).filter(Boolean).length;
 const c=role=>pick(ctx.filter(r=>r.split===split&&r.role===role)),v=vocab[split];
 const pattern=rand(10),style=rand(8);
 const intro=c('intro'),ang=c('anger'),end=c('end'),bridges=shuf(ctx.filter(r=>r.split===split&&r.role==='bridge'));
 const p=[];
 // Vary complaint order and location of anger rather than use one sandwich.
 const b=shuf(issueBlocks);
 if(pattern!==6&&pattern!==8)p.push(cx(intro));
 if(pattern===0||pattern===3||pattern===8)p.push(cx(ang));
 for(let j=0;j<b.length;j++){
  if(j){p.push(cx(pick(v.link).trim()));if((pattern===1||pattern===4)&&j===1)p.push(cx(ang));if((pattern===2||pattern===5||pattern===9)&&j===1)p.push(cx(bridges[0]));}
  p.push(...b[j]);
  if(j===0&&pattern===6)p.push(cx(intro));
 }
 if(![0,1,3,4,8].includes(pattern))p.push(cx(ang));
 if(pattern===8)p.push(cx(intro));
 p.push(cx(end));
 // Length target is independent of label, with incidental context inserted at different locations.
 const target=100+rand(61);
 for(const bridge of bridges){
  if(p.reduce((n,x)=>n+words(x.text),0)>=target)break;
  if(!p.some(x=>x.text===bridge.text))p.splice(pattern%2?1:p.length-1,0,cx(bridge));
 }
 let text='',spans=[],rootMap=new Map(),relationPending=[];
 for(const q of p){
  let t=q.text.trim();if(!t)continue;
  if(style===1||style===5)t=replace(t);
  if(style===2||style===5)t=t.replace(/[.!?;,]/g,' ');
  if(style===3)t=t.replace(/ /g,'  ');
  if(style===4)t=t.toLowerCase();
  if(style===6)t=t.replace(/\bplease\b/gi,'plz').replace(/\bkarna\b/gi,'krna').replace(/\bkarwai\b/gi,'karwaai');
  if(style===7)t=t.replace(/\bki\b/gi,'ki').replace(/\bhai\b/gi,'hy').replace(/\bho raha\b/gi,'hora');
  if(text)text+=style===3?'  ':(q.status==='context'&&q.text.trim().split(/\s+/).length>6&&style!==2?'. ':' ');
  const start=text.length;text+=t;
  const span={id:'s'+spans.length,start,end:text.length,text:t,department:D[q.d]??null,status:q.status};
  spans.push(span);
  if(q.id&&q.status==='affirmed')rootMap.set(q.id,span.id);
  if(q.status==='consequence')relationPending.push([q.root,span.id]);
 }
 const n=words(text),key=normalize(text);
 // Every accepted row contains an abusive/sarcastic blame context, 100–200 words, >=2 issue mentions.
 const issues=issueBlocks.flat().filter(q=>q.id||q.status==='consequence').length;
 if(n<100||n>200||key.split(' ').filter(Boolean).length>200||issues<2||seen.has(key)||fps.has(fp(text))){excluded[split]=(excluded[split]??0)+1;return false;}
 const expected=[...new Set(spans.filter(s=>s.status==='affirmed').map(s=>s.department))].sort(),needs_review=expected.length===0||expected.length>2||spans.some(s=>s.status==='uncertain');
 const ids=[...new Set(issueBlocks.flat().map(x=>x.id??x.root).filter(Boolean))];
 const relations=relationPending.map(([r,to])=>({from:rootMap.get(r),to,type:'causes_consequence'}));
 const row={id:'ln10-'+split+'-'+all[split].length,split:split==='test'?'validation':split,family:'ln10-'+split+'-'+ids.slice().sort().join('+'),root_families:ids,text,spans,relations,expected,needs_review,category,style:'pattern'+pattern+'_noise'+style,issue_mentions:issues,provenance:'ai-authored-long-narrative-composition'};
 const e=validate([row]);if(e.length)throw Error('invalid '+e.join(';'));
 seen.add(key);all[split].push(row);return true;
}
for(const [split,scale] of [['train',1],['calibration',.1],['test',1]]){
 all[split]=[];
 const r=roots.filter(x=>x.split===split),c=cause.filter(x=>x.split===split),v=vocab[split],u=review.filter(x=>x.split===split&&x.role==='uncertain'),o=review.filter(x=>x.split===split&&x.role==='context');
 const by=d=>r.filter(x=>x.d===d);
 if(ds.some(d=>by(d).length<5)||!c.length||u.length<2||o.length<2)throw Error('insufficient roots '+split);
 const fill=(cat,n,make)=>{let made=0;for(let i=0;made<n&&i<200000;i++)if(add(split,cat,make(i),i))made++;if(made!==n)throw Error('quota shortfall '+split+' '+cat+' '+made+'/'+n);};
 for(const [d,e] of pairs)fill('dual',200*scale,()=>[[act(pick(by(d)))],[act(pick(by(e)))]]);
 for(const dd of comb(ds,3))fill('multi_3',80*scale,()=>dd.map(d=>[act(pick(by(d)))]));
 for(const k of [4,5,6])fill('multi_'+k,quota['multi_'+k]*scale,()=>pick(comb(ds,k)).map(d=>[act(pick(by(d)))]));
 function causal(i,independent){
  const q=pick(c),a=act(q),effect=sp(q.ed,'consequence',q.effect,null,q.id);
  const block=i%2?[a,cx(pick(v.cause).trim()),effect]:[effect,cx(pick(v.reverse).trim()),a];
  const blocks=[block];if(independent)blocks.push([act(pick(by(pick(ds.filter(d=>d!==q.d)))))]);
  return blocks;
 }
 for(const cat of ['causal_plus_independent','causal_only'])fill(cat,quota[cat]*scale,i=>causal(i,cat==='causal_plus_independent'));
 function decoy(q,role){return sp(q.d,role,pick(role==='negated'?v.neg:v.res)+q.text+pick(role==='negated'?v.negEnd:v.resEnd),q.id);}
 for(const cat of ['negated','resolved'])fill(cat,quota[cat]*scale,i=>{
  const d=pick(ds),q=pick(by(d)),p=pick(by(pick(ds.filter(x=>x!==d))));const b=[[decoy(q,cat)],[act(p)]];
  // Half include another independently actionable issue; do not always imply one active label.
  if(i%2){const k=pick(ds.filter(x=>x!==p.d&&x!==q.d));b.push([act(pick(by(k)))]);}return b;
 });
 for(const d of ds)fill('same_department',100*scale,()=>{const p=pick(by(d)),q=pick(by(d).filter(x=>x.id!==p.id));return [[act(p)],[act(q)]];});
 fill('active_uncertain',200*scale,i=>{const q=pick(u),p=pick(r),b=[[act(p)],[sp('n','uncertain',q.text,q.id)]];if(i%2)b.push([act(pick(by(pick(ds.filter(d=>d!==p.d)))))]);return b;});
 fill('uncertain_two',100*scale,i=>{const p=pick(u),q=pick((i%2?u:o).filter(x=>x.id!==p.id));return [[sp('n',p.role,p.text,p.id)],[sp('n',q.role,q.text,q.id)]];});
 fill('no_active',100*scale,i=>{const p=pick(r),q=pick(r.filter(x=>x.id!==p.id));return [[decoy(p,'negated')],[decoy(q,'resolved')]];});
 if(all[split].length!==10000*scale)throw Error('dataset count '+split);
}
const evals={train:all.train,calibration:all.calibration,test:all.test};
const rootOwners=new Map();
for(const [n,a] of Object.entries(evals)){
 const audit=auditSplit(a);
 if(audit.invalid||audit.duplicate_rows||audit.conflicting_groups||audit.pii_like||audit.review_contract_violations||audit.over_limit||a.some(r=>r.issue_mentions<2||r.text.split(/\s+/).length<100))throw Error('integrity '+n+' '+JSON.stringify(audit));
 for(const r of a)for(const k of r.root_families){if(rootOwners.has(k)&&rootOwners.get(k)!==n)throw Error('root leakage '+k);rootOwners.set(k,n);}
 dump(n,a);
}
const overlaps=[compareSplits(all.train,all.calibration),compareSplits(all.train,all.test),compareSplits(all.calibration,all.test)];
if(overlaps.some(x=>x.exact_overlap||x.family_overlap||x.label_conflicts))throw Error('split leakage');
dump('short_replay_train',stage2.train);dump('short_replay_calibration',stage2.calibration);
function stats(a){return {n:a.length,category:Object.fromEntries(Object.keys(quota).map(k=>[k,a.filter(r=>r.category===k).length])),active_count:Object.fromEntries(Array.from({length:7},(_,i)=>[i,a.filter(r=>r.expected.length===i).length])),review:a.filter(r=>r.needs_review).length,root_ids:new Set(a.flatMap(r=>r.root_families)).size,lengths:auditSplit(a).lengths,min_words:Math.min(...a.map(r=>r.text.split(/\s+/).length)),max_words:Math.max(...a.map(r=>r.text.split(/\s+/).length)),min_mentions:Math.min(...a.map(r=>r.issue_mentions)),patterns:new Set(a.map(r=>r.style)).size};}
const manifest={splits:Object.fromEntries(Object.entries(evals).map(([n,a])=>[n,stats(a)])),hashes:Object.fromEntries(Object.keys(evals).map(n=>[n,sha(fs.readFileSync(out+'/'+n+'.jsonl'))])),short_replay_train:600,short_replay_calibration:200,overlaps,excluded,private_holdout_accessed:false,prior_full_text_overlap:0,holdout_fingerprint_collisions:0,limitations:['Synthetic long compositions, independently authored source banks per split but reused roots within split; not 10,000 independently authored observations.','All reports have at least two issue mentions; some mentions are consequences, denied, resolved or uncertain, not two active departments.','Anger/sarcasm and incidental fictional placeholders are deliberately varied; no real PII.','Lexical audit cannot prove semantic independence. Test is public research benchmark, not the private sealed final test.']};
save('manifest',manifest);console.log('LONG10K_PREP '+JSON.stringify({splits:manifest.splits,hashes:manifest.hashes,near_overlap:overlaps.map(x=>x.near_duplicate),excluded}));
