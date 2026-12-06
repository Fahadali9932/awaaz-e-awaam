import fs from 'node:fs';
import crypto from 'node:crypto';
import {normalize,auditSplit,compareSplits} from '../../run013/diagnostics.mjs';
import {validate} from '../stage2/audit.mjs';
const D={e:'kelectric',r:'kmc',w:'kwsc',g:'ssgc',s:'sswmb',b:'sbca'},ds=Object.keys(D);
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),rows=p=>fs.readFileSync(p,'utf8').split(/\r?\n/).filter(s=>s.trim()).map(JSON.parse);
const lines=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8').split(/\r?\n/).filter(s=>s.trim()&&!s.startsWith('#')).map(s=>s.split('|'));
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const out='final20k-input';fs.mkdirSync(out,{recursive:true});
const dump=(n,x)=>fs.writeFileSync(out+'/'+n+'.jsonl',x.map(r=>JSON.stringify(r)).join('\n')+'\n');
const oldLong=Object.fromEntries(['train','calibration','test'].map(n=>[n,rows('frozen/long/long10k-input/'+n+'.jsonl')]));
const prior=[...Object.values(oldLong).flat(),...rows('targeted-input/train.jsonl'),...rows('targeted-input/calibration.jsonl'),...rows('frozen/challenge/challenge.jsonl'),...rows('frozen/targeted/targeted-input/fresh.jsonl'),...rows('frozen/break/direct.jsonl'),...['train','validation','calibration','safety'].flatMap(n=>rows('frozen/stage2/'+n+'.jsonl')),...['train','selection','historical','fresh','safety'].flatMap(n=>rows('frozen/run010/'+n+'.jsonl'))];
const seen=new Set(prior.map(r=>normalize(r.text)));
const h=read('tools/ai_factory/arif/master-program/stage2/holdout-commitment.json'),packed=Buffer.from(h.fingerprints_base64,'base64');
const fps=new Set(Array.from({length:packed.length/8},(_,i)=>packed.subarray(i*8,i*8+8).toString('hex')));
if(packed.length!==4800||fps.size!==600||sha([...fps].join('\n'))!==h.hash_manifest_sha256)throw Error('holdout commitment mismatch');
const fp=t=>sha(h.fingerprint_salt+'|'+t.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}_]+/gu,' ').trim()).slice(0,16);
const roots=lines('./roots.txt').map(([split,d,id,text])=>({split,d,id,text}));
roots.push(...lines('../stage2/expansion-train-roots.txt').filter(x=>x[0]==='train').map(([split,id,d,text])=>({split,d,id,text})));
roots.push(...lines('../long10k/roots.txt').filter(x=>x[0]==='train').map(([split,d,id,text])=>({split,d,id,text})));
roots.push(...lines('../stage2/expansion-dev-cal-roots.txt').filter(x=>x[0]==='calibration').map(([split,id,d,text])=>({split,d,id,text})));
const causes=lines('../stage2/expansion-causal-roots.txt').filter(x=>['train','calibration'].includes(x[0])).map(([split,id,d,text,ed,effect])=>({split,d,id,text,ed,effect}));
// New held-out causal examples, not the previous test root banks.
const testCa=[
['e','w','company transformer ki outgoing branch dead hai poore block ke meter inputs off','private electric booster tank tak pani nahi bhej rha board ke direct nal mein flow maujood hai'],
['r','w','KMC rainwater culvert ka mouth malbe se jam hai','saaf barsaat ka pani jama hua sewer aur drinking supply normal hai'],
['w','r','water board ki potable main fitting crack hai clear water leak hai','usi pani se road geeli hai asphalt ka alag fault nahi'],
['g','w','SSGC ka common regulator gas flow deliver nahi kar raha connected meters zero','gas geyser thanda hai board ke pani ka pressure normal hai'],
['s','b','public refuse collection point ka kooda uthaya nahi ab wahin jalaya ja raha','building ke andar smoke hai supporting structure normal hai'],
['b','r','occupied imarat ki load bearing slab se concrete gir raha hai','log public rasta avoid karte hain footpath mein koi alag damage nahi']
];
causes.push(...testCa.map(([d,ed,text,effect],i)=>({split:'test',d,ed,text,effect,id:'fca-test-'+i})));
const reviews=lines('../targeted/review-roots.txt').filter(x=>['train','calibration'].includes(x[0])).map(([split,status,text],i)=>({split,status,text,id:'rv-'+i}));
reviews.push(...[
['uncertain','ghar ke room ka switch off hai ya incoming meter ka fault check nahi hua'],
['uncertain','pipe ka source maloom nahi private cylinder ya public gas line identify nahi ki'],
['uncertain','road ka owner cantonment society ya KMC maloom nahi'],
['uncertain','chhat se tukra gira paint tha ya structural concrete engineer ne nahi dekha'],
['uncertain','tanki ke valve aur direct board supply dono unchecked hain'],
['uncertain','boriyan maal delivery ki hain ya missed municipal pickup pata nahi'],
['context','private phone ki battery warranty reject hui hai'],
['context','private cylinder booking ka refund nahi mila public gas service sahi hai'],
['context','college portal mein assignment submit nahi hota'],
['context','private fan ka bearing jam hai utility electricity bilkul normal hai']
].map(([status,text],i)=>({split:'test',status,text,id:'frv-test-'+i})));
const ctx=lines('./context.txt').map(([split,kind,text],i)=>({split,kind,text,id:'ctx-'+i}));
ctx.push(...lines('../long10k/narratives.txt').filter(x=>x[0]==='calibration').map(([split,kind,text],i)=>({split,kind:({anger:'abuse',intro:'polite',bridge:'follow',end:'close'})[kind],text,id:'ctx-cal-'+i})));
ctx.push(...[
['noise','sir meri request note karen aur status update dein'],
['noise','[CAL_SAMPLE_NAME] sample locality se report bhej raha hun'],
['polite','Hamari taraf se residents ki observations yahan likhi ja rahi hain taake staff ko inspection ka background samajh mein aa sake'],
['follow','Pehli application mein ham ne mukhtasar baat likhi thi is liye ab mazeed tafseel ke sath report jama karwa rahe hain'],
['close','Guzarish hai ke report ke har point ki tasdeeq kar ke progress ki update di jaye ham aap ke jawab ka intezar karenge']
].map(([kind,text],i)=>({split:'calibration',kind,text,id:'ctx-cal-extra-'+i})));
const rootOwner=new Map();
for(const r of [...roots,...causes,...reviews,...ctx]){const k=normalize(r.text);if(rootOwner.has(k)&&rootOwner.get(k)!==r.split)throw Error('root crossing '+r.id);rootOwner.set(k,r.split);}
let state=2061226;function rand(n){state^=state<<13;state^=state>>>17;state^=state<<5;return(state>>>0)%n;}
const pick=a=>{if(!a.length)throw Error('empty bank');return a[rand(a.length)];};
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=rand(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;};
const pairs=ds.flatMap((d,i)=>ds.slice(i+1).map(e=>[d,e]));
const comb=(a,k)=>k===0?[[]]:a.flatMap((x,i)=>comb(a.slice(i+1),k-1).map(z=>[x,...z]));
const sp=(d,status,text,id=null,root=null)=>({d,status,text,id,root});
const act=r=>sp(r.d,'affirmed',r.text,r.id);
const cx=t=>sp('n','context',typeof t==='string'?t:t.text);
const wr=t=>t.trim().split(/\s+/u).filter(Boolean).length;
const quota={single:1800,same_department:600,dual:3000,causal_only:600,causal_plus_independent:600,negated:1000,resolved:1000,multi:1000,active_uncertain:300,no_active:100};
if(Object.values(quota).reduce((a,b)=>a+b,0)!==10000)throw Error('quota');
const forms={
 train:{join:['',' aur ',' phir ',';',' + ',' aur sun ',' btw ',' alag baat ',' dosri side ',' / '],neg:['yeh jhoot hai ke ','afwah thi ke ','nahi bhai aisa nahi ke ','jo bola tha ke '],nend:[' staff ne check kia aisa fault nahi',' ye claim ghalat nikla',' is baat ki tardeed hai',' magar ye sach nahi'],res:['pehle ','purani file mein ','kal tak ','old case: '],rend:[' ab repair ho chuki',' lekin ab theek hai',' kaam complete ho gya',' ab normal hai'],cause:[' isi liye ',' is ki wajah se ',' tabhi ',' natija ye hai '],reverse:[' kyun ke ',' because ',' asal fault ye hai ke ']},
 calibration:{join:['',' is ke sath ',' phir ',' . ',' aur '],neg:['durust nahi ke ','pehle afwah thi ke '],nend:[' staff ne ilzam ghalat paya',' aisi kharabi nahi'],res:['purani darkhwast mein ','pichlay record mein '],rend:[' ab theek kar diya',' magar repair mukammal'],cause:[' is ka natija ',' isi fault ki wajah se '],reverse:[' sabab yeh hai ke ',' is liye ke ']},
 test:{join:['',' aur haan ',' baqi aik baat ',' ... ',' aur ',' / ',' doosri jagah '],neg:['log bolte thay ke ','is daway ko sach na samjho ke ','kisi ne ilzam lagaya ke '],nend:[' check karwaya to ghalat nikla',' inspection mein aisa kuch nai mila',' ye baat confirm jhooti hai'],res:['jo case band ho gaya us mein ','pichli baar tha ke ','sirf purana zikr hai ke '],rend:[' woh issue solve ho gaya ab nahi',' ab service restore hai',' us par repair ho chuki'],cause:[' tabhi ye hua ke ',' is ka asar ',' isi sabab '],reverse:[' reason yeh hai ke ',' asal source dekho ']}
};
const typo=t=>t.replace(/\bbijli\b/gi,'bjli').replace(/\bbijlee\b/gi,'bijli').replace(/\bpani\b/gi,'paani').replace(/\bnahi\b/gi,'ni').replace(/\bmein\b/gi,'me').replace(/\bgali\b/gi,'gli').replace(/\btheek\b/gi,'thik').replace(/\bhai\b/gi,'hy').replace(/\bkarna\b/gi,'krna').replace(/\bpoori\b/gi,'puri').replace(/\bmasla\b/gi,'msla');
const datasets={},excluded={};
function build(split,name,category,blocks,isLong,i){
 const v=forms[split],b=shuffle(blocks),p=[],sty=rand(10),shape=rand(12);
 const c=k=>pick(ctx.filter(x=>x.split===split&&x.kind===k));
 if(isLong){
  // Normal, polite, lengthy narrative. Never add insults or misleading third faults.
  const fillers=shuffle(ctx.filter(x=>x.split===split&&['polite','follow','close'].includes(x.kind)));
  if(shape%3!==0)p.push(cx(c('polite')));
  for(let j=0;j<b.length;j++){if(j){p.push(cx(pick(['Iske ilawa','Doosri jagah par','Is se alag','Saath hi','Aur ek observation'])));if(shape%2)p.push(cx(c('follow')));}p.push(...b[j]);}
  p.push(cx(c('close')));
  const goal=100+rand(70);
  for(const f of fillers){if(p.reduce((s,x)=>s+wr(x.text),0)>=goal)break;if(!p.some(x=>x.text===f.text))p.splice(shape%2?1:p.length-1,0,cx(f));}
 }else{
  // Variable sentence order, length, omission of greetings, abuse at arbitrary points.
  if(shape%4===0)p.push(cx(c('noise')));
  for(let j=0;j<b.length;j++){if(j){p.push(cx(pick(v.join)));if(rand(3)===0)p.push(cx(c('noise')));}p.push(...b[j]);}
  const insert=q=>{const safe=Array.from({length:p.length+1},(_,i)=>i).filter(i=>!(i>0&&i<p.length&&(p[i].status==='consequence'||p[i-1].status==='consequence'||(p[i].status==='context'&&p[i+1]?.status==='consequence')||(p[i-1].status==='context'&&p[i-2]?.status==='consequence'))));p.splice(pick(safe),0,q);};
  if(rand(4)!==0)insert(cx(c('abuse')));
  if(rand(3)===0)insert(cx(c('noise')));
  if(shape===2||shape===7||shape===10){
   const fillers=shuffle(ctx.filter(x=>x.split===split&&['polite','follow','close','noise'].includes(x.kind)));
   const goal=70+rand(90);
   for(const f of fillers){if(p.reduce((s,x)=>s+wr(x.text),0)>=goal)break;if(!p.some(x=>x.text===f.text))insert(cx(f));}
  }
 }
 // Do not insert interruptions inside linked causal blocks: if a cause and effect exist,
 // place context before or after the entire block rather than between relation markers.
 // Relations track source IDs even when independent blocks are reordered.
 let text='',spans=[],activeMap=new Map(),pending=[];
 const sep=isLong?' ':[' ',' ','\n','  ',' ... ','; ',' / ',' ','\n',' '][sty];
 for(const q of p){
  let t=q.text.trim();if(!t)continue;
  if(!isLong&&[1,4,8].includes(sty))t=typo(t);
  if(!isLong&&[2,4].includes(sty))t=t.replace(/[.!?;,]/g,' ');
  if(!isLong&&sty===3)t=t.toLowerCase();
  if(!isLong&&sty===5)t=t.replace(/\bbhenchod\b/gi,'bhnch0d').replace(/\bmadarchod\b/gi,'maderchod');
  if(!isLong&&sty===6)t=t.replace(/\bplease\b/gi,'plz').replace(/\bkarwai\b/gi,'karwaai').replace(/\bke\b/gi,'k');
  if(text)text+=sep;
  const start=text.length;text+=t;
  const a={id:'s'+spans.length,start,end:text.length,text:t,department:D[q.d]??null,status:q.status};
  spans.push(a);if(q.id&&q.status==='affirmed')activeMap.set(q.id,a.id);if(q.status==='consequence')pending.push([q.root,a.id]);
 }
 const key=normalize(text),n=wr(text),nNorm=wr(key);
 if(n<5||n>200||nNorm>200||(isLong&&n<100)||seen.has(key)||fps.has(fp(text))){excluded[name]=(excluded[name]??0)+1;return false;}
 const expected=[...new Set(spans.filter(s=>s.status==='affirmed').map(s=>s.department))].sort();
 const needs_review=expected.length===0||expected.length>2||spans.some(s=>s.status==='uncertain');
 if(isLong&&(expected.length!==2||needs_review||spans.filter(s=>s.status==='affirmed').length!==2))throw Error('dual contract');
 const ids=[...new Set(blocks.flat().map(x=>x.id??x.root).filter(Boolean))],relations=pending.map(([root,to])=>({from:activeMap.get(root),to,type:'causes_consequence'}));
 const row={id:'f20-'+name+'-'+datasets[name].length,split:split==='test'?'validation':split,family:'f20-'+split+'-'+ids.slice().sort().join('+'),root_families:ids,text,spans,relations,expected,needs_review,category,style:isLong?'normal_long':'shape'+shape+'_noise'+sty,provenance:'ai-authored-varied-composition'};
 const errors=validate([row]);if(errors.length){if(errors.every(x=>x.startsWith('over_limit:'))){excluded[name]=(excluded[name]??0)+1;return false;}throw Error('invalid '+errors.join(';'));}
 seen.add(key);datasets[name].push(row);return true;
}
for(const [split,n] of [['train',10000],['calibration',1000],['test',1000]]){
 const pattern=split+'_pattern',dual=split+'_dual';datasets[pattern]=[];datasets[dual]=[];
 const rootsHere=roots.filter(r=>r.split===split),ca=causes.filter(r=>r.split===split),rv=reviews.filter(r=>r.split===split),v=forms[split];
 const by=d=>rootsHere.filter(r=>r.d===d),u=rv.filter(r=>r.status==='uncertain'),o=rv.filter(r=>r.status==='context');
 if(ds.some(d=>by(d).length<5)||!ca.length||u.length<2||o.length<2)throw Error('insufficient roots '+split);
 const fill=(name,cat,count,make,long=false)=>{let k=0;for(let i=0;k<count&&i<200000;i++)if(build(split,name,cat,make(i),long,i))k++;if(k!==count)throw Error('quota '+name+' '+cat+' '+k+'/'+count);};
 const scale=n/10000;
 const q=(cat,fn)=>fill(pattern,cat,quota[cat]*scale,fn);
 q('single',i=>[[act(pick(by(ds[i%6])))]]);
 q('same_department',i=>{const p=pick(by(ds[i%6])),q=pick(by(p.d).filter(r=>r.id!==p.id));return [[act(p)],[act(q)]];});
 for(const [d,e] of pairs)fill(pattern,'dual',200*scale,()=>[[act(pick(by(d)))],[act(pick(by(e)))]]);
 function causal(i,independent){const p=pick(ca),a=act(p),ef=sp(p.ed,'consequence',p.effect,null,p.id);const block=i%2?[a,cx(pick(v.cause)),ef]:[ef,cx(pick(v.reverse)),a];const b=[block];if(independent)b.push([act(pick(by(pick(ds.filter(x=>x!==p.d)))))]);return b;}
 q('causal_only',i=>causal(i,false));q('causal_plus_independent',i=>causal(i,true));
 function decoy(p,k,i){
  const pre=pick(k==='negated'?v.neg:v.res),post=pick(k==='negated'?v.nend:v.rend);
  // Prefix-only and suffix-only variants, plus corrections after a full proposition.
  const explicit=k==='negated'?'inspection mein yeh report ghalat sabit hui ke ':'ab repair ho chuki purani report yeh thi ke ';
  return sp(p.d,k,(i%3===0?explicit:i%3===1?'':pre)+p.text+(i%3!==0?post:''),p.id);
 }
 for(const cat of ['negated','resolved'])q(cat,i=>{const d=pick(ds),p=pick(by(d)),a=pick(by(pick(ds.filter(x=>x!==d)))),b=[[decoy(p,cat,i)],[act(a)]];if(i%2)b.push([act(pick(by(pick(ds.filter(x=>x!==d&&x!==a.d)))))]);return b;});
 q('multi',i=>pick(comb(ds,3+i%4)).map(d=>[act(pick(by(d)))]));
 q('active_uncertain',i=>{const a=pick(rootsHere),r=pick(u),b=[[act(a)],[sp('n','uncertain',r.text,r.id)]];if(i%2)b.push([act(pick(by(pick(ds.filter(x=>x!==a.d)))))]);return b;});
 q('no_active',i=>{if(i%2){const a=pick(rootsHere),b=pick(rootsHere.filter(x=>x.id!==a.id));return [[decoy(a,'negated',i)],[decoy(b,'resolved',i)]];}const a=pick(o),b=pick(o.filter(x=>x.id!==a.id));return [[sp('n','context',a.text,a.id)],[sp('n','context',b.text,b.id)]];});
 for(const [j,[d,e]] of pairs.entries())fill(dual,'dual',Math.floor(n/15)+(j<n%15?1:0),()=>[[act(pick(by(d)))],[act(pick(by(e)))]],true);
 if(datasets[pattern].length!==n||datasets[dual].length!==n)throw Error('size');
}
const owner=new Map();
for(const [name,a] of Object.entries(datasets)){
 const split=name.split('_')[0],audit=auditSplit(a);
 if(audit.invalid||audit.duplicate_rows||audit.conflicting_groups||audit.pii_like||audit.review_contract_violations||audit.over_limit)throw Error('integrity '+name);
 for(const r of a)for(const k of r.root_families){if(owner.has(k)&&owner.get(k)!==split)throw Error('root leakage '+k);owner.set(k,split);}
 dump(name,a);
}
const train=[...datasets.train_pattern,...datasets.train_dual],cal=[...datasets.calibration_pattern,...datasets.calibration_dual],test=[...datasets.test_pattern,...datasets.test_dual];
const overlaps=[compareSplits(train,cal),compareSplits(train,test),compareSplits(cal,test)];
if(overlaps.some(x=>x.exact_overlap||x.family_overlap||x.label_conflicts))throw Error('split leakage');
function stats(a){return {n:a.length,lengths:auditSplit(a).lengths,min_words:Math.min(...a.map(r=>wr(r.text))),max_words:Math.max(...a.map(r=>wr(r.text))),styles:new Set(a.map(r=>r.style)).size,roots:new Set(a.flatMap(r=>r.root_families)).size,review:a.filter(r=>r.needs_review).length,categories:Object.fromEntries([...new Set(a.map(r=>r.category))].map(k=>[k,a.filter(r=>r.category===k).length])),pairs:Object.fromEntries(pairs.map(([d,e])=>{const k=[D[d],D[e]].sort().join('+');return [k,a.filter(r=>r.category==='dual'&&r.expected.join('+')===k).length];}))};}
const manifest={splits:Object.fromEntries(Object.entries(datasets).map(([k,a])=>[k,stats(a)])),hashes:Object.fromEntries(Object.keys(datasets).map(n=>[n,sha(fs.readFileSync(out+'/'+n+'.jsonl'))])),overlaps,excluded,private_holdout_accessed:false,prior_exact_overlap:0,limitations:'Synthetic varied compositions, not 20k independently authored reports. Shared root families within split. Fresh test/calibration source families disjoint from training.'};
fs.writeFileSync(out+'/manifest.json',JSON.stringify(manifest,null,2)+'\n');console.log('FINAL20K_PREP '+JSON.stringify({splits:manifest.splits,near_overlap:overlaps.map(x=>x.near_duplicate),excluded}));
