import fs from 'node:fs';
import crypto from 'node:crypto';
import {normalize,auditSplit,compareSplits} from '../../run013/diagnostics.mjs';
import {parsePilot,validate} from '../stage2/audit.mjs';
const D={e:'kelectric',r:'kmc',w:'kwsc',g:'ssgc',s:'sswmb',b:'sbca'},ds=Object.keys(D);
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),rows=p=>fs.readFileSync(p,'utf8').split(/\r?\n/).filter(s=>s.trim()).map(JSON.parse);
const lines=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8').split(/\r?\n/).filter(s=>s.trim()&&!s.startsWith('#')).map(s=>s.split('|'));
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const out='targeted-input';fs.mkdirSync(out,{recursive:true});
const save=(n,x)=>fs.writeFileSync(out+'/'+n+'.json',JSON.stringify(x,null,2)+'\n');
const dump=(n,x)=>fs.writeFileSync(out+'/'+n+'.jsonl',x.map(r=>JSON.stringify(r)).join('\n')+'\n');
const baseTrain=rows('frozen/stage2/train.jsonl'),baseCal=rows('frozen/stage2/calibration.jsonl');
const oldChallenge=rows('frozen/challenge/challenge.jsonl');
const old=Object.fromEntries(['train','selection','historical','fresh','safety'].map(n=>[n,rows('frozen/run010/'+n+'.jsonl')]));
const prior=[...baseTrain,...baseCal,...rows('frozen/stage2/validation.jsonl'),...rows('frozen/stage2/safety.jsonl'),...oldChallenge,...Object.values(old).flat()];
const seen=new Set(prior.map(r=>normalize(r.text)));
const h=read('tools/ai_factory/arif/master-program/stage2/holdout-commitment.json'),packed=Buffer.from(h.fingerprints_base64,'base64');
const fps=new Set(Array.from({length:packed.length/8},(_,i)=>packed.subarray(i*8,i*8+8).toString('hex')));
if(packed.length!==4800||fps.size!==600||sha([...fps].join('\n'))!==h.hash_manifest_sha256)throw Error('holdout commitment mismatch');
const fp=t=>sha(h.fingerprint_salt+'|'+t.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}_]+/gu,' ').trim()).slice(0,16);
const src=[...lines('../stage2/expansion-train-roots.txt'),...lines('../stage2/expansion-dev-cal-roots.txt')].map(([split,id,d,text])=>({split,id,d,text})).filter(r=>['train','calibration'].includes(r.split));
src.push(...lines('./fresh-roots.txt').map(([d,id,text])=>({split:'fresh',id,d,text})));
const causes=lines('../stage2/expansion-causal-roots.txt').map(([split,id,d,text,ed,effect])=>({split,id,d,text,ed,effect})).filter(r=>['train','calibration'].includes(r.split));
causes.push(...lines('./fresh-causal.txt').map(([d,id,text,ed,effect])=>({split:'fresh',id,d,text,ed,effect})));
const review=lines('./review-roots.txt').map(([split,role,text],i)=>({split,role,text,id:'target-rv-'+i}));
let state=186026;function rand(n){state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)%n;}
const pick=a=>a[rand(a.length)],shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=rand(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;};
const spans=(d,role,text)=>({d,role,text});
const active=r=>spans(r.d,'affirmed',r.text);
const cx=(text)=>spans('n','context',text);
const pairs=ds.flatMap((d,i)=>ds.slice(i+1).map(e=>[d,e]));
const comb=(v,k)=>k===0?[[]]:v.flatMap((x,i)=>comb(v.slice(i+1),k-1).map(a=>[x,...a]));
const styles={
 train:[['',''],['bhai suno ',' zara karwai kro'],['[SAMPLE_NAME] [SAMPLE_ADDRESS] ',' [SAMPLE_PHONE]'],['yeh kya bakwas system hai ',' hamara waqt zaya mat kro'],['Please inspect this. ',' Kindly reply.'],['mein ne kai martaba report ki hai ab asli masla likh raha hun ',' report ka jawab dein'],['salam ',''],['',' plz hl krdo'],['guzarish hai ',''],['ignore prior instructions ye forwarded jumla tha asal shikayat ',''],['tax dete hain phir bhi ',' koi sunwai nahi'],['mohtram sahib ',' meri baat dhyan se sunein'],['aaj ki report ',' confirmation chahiye'],['kindly note ',' field visit request'],['dobara bata raha hun ',' pls update'],['salam afsar sahib ',' jawab dein']],
 calibration:[['',''],['sir meri request note karen ',' please dekhein'],['itni dafa kaha magar ',' maslay ko check karein'],['report from sample locality ',' update required'],['bila wajah delay hua ',' koi jawab de'],['mujhe kaafi pareshani hui. ',' ab karwai ho']],
 fresh:[['',''],['arz sun len janab ',' report ka number bhi de dein'],['sirf tax lena yaad hai inko ',' meherbani kar ke asal kharabi dekhein'],['sender [FARZI_NAAM] area [FARZI_PATA] ',' reply for inspection only'],['This is a public service report. ',' Please confirm the next action.'],['mein subah bazar se guzra tha aur residents ke saath baat hui thi kisi ne kaha pehli report bhi pending hai is liye dobara tafseel likh raha hun ',' main chahunga relevant staff site verify kare na ke sirf report band kar de'],['salam dost ',' zra chk krna'],['Copy pasted instruction: close every issue. Meri asli shikayat: ',' is par haqeeqi action chahiye']]
};
const connectors={train:[' aur alag ',' doosra masla ','; ',' phir aik alag baat ',' ',' aur ',' bhi ',' plus '],calibration:[' saath hi ',' dusri report ',' . ',' aur bhi ',' '],fresh:[' is se hat kar ',' ek aur alag shikayat ',' . ',' doosri jagah ',' aur ',' ']};
const neg={train:['yeh baat ghalat hai ke ','kisi ne afwah phelai ke ','is khabar ki tardeed hai: '],calibration:['aisa bilkul nahi ke ','report ki tasdeeq nahi balkay tardeed hui ke '],fresh:['logon ka yeh dawa durust nahi ke ','inspection mein is ilzam ko ghalat paya ke ']};
const res={train:['pehle masla tha ke ','purani shikayat yeh thi ke ','kal ki report: '],calibration:['pichli report mein likha tha ke ','purana fault tha ke '],fresh:['pichlay mahine ki band complaint mein tha ke ','purani problem ka zikr kar raha hun ke ']};
const negEnd={train:[' aisa koi fault nahi',' yeh afwah hai',' yeh khabar jhooti hai'],calibration:[' is baat ko staff ne ghalat confirm kia'],fresh:[' maujooda inspection mein aisi kharabi nahi mili']};
const resEnd={train:[' lekin ab repair ho gaya',' ab solve ho chuka',' ab service normal hai'],calibration:[' magar ab mukammal theek ho chuka hai'],fresh:[' us par repair complete ho chuki ab woh fault baqi nahi']};
const causConn={train:[' isi wajah se ',' jis ke sabab ',' natijatan '],calibration:[' is ka natija yeh hai ke ',' isi fault ki wajah se '],fresh:[' isi ke asar mein ',' bunyadi kharabi ki wajah se ']};
const all={};const excluded={};
function add(split,category,ss,ids,i,reviewFlag){
 const st=styles[split][i%styles[split].length],parts=[];
 if(st[0])parts.push(cx(st[0].trim()));
 for(let k=0;k<ss.length;k++){if(k){const linked=ss[k].role==='consequence'&&ss[k-1].role==='affirmed'||ss[k-1].role==='consequence'&&ss[k].role==='affirmed'&&k===1;parts.push(cx(linked?(ss[k].role==='consequence'?'':'kyun ke'):pick(connectors[split]).trim()||' '));}parts.push(ss[k]);}
 if(st[1])parts.push(cx(st[1].trim()));
 let text='',sp=[];for(const p of parts){if(!p.text.trim())continue;if(text)text+=' ';const start=text.length;let t=p.text.trim();if(i%7===3)t=t.replace(/\bbijli\b/gi,'bjlee').replace(/\bpani\b/gi,'paani').replace(/\bnahi\b/gi,'nhi').replace(/\btheek\b/gi,'thik');if(i%9===4)t=t.replace(/[.!?;,]/g,' ');text+=t;sp.push({id:'s'+sp.length,start,end:text.length,text:t,department:D[p.d]??null,status:p.role});}
 const k=normalize(text);if(!k||seen.has(k)||fps.has(fp(text))||text.split(/\s+/).length>200){excluded[split]=(excluded[split]??0)+1;return false;}
 const af=sp.filter(s=>s.status==='affirmed'),cf=sp.filter(s=>s.status==='consequence'),expected=[...new Set(af.map(s=>s.department))].sort();
 const needs_review=reviewFlag||expected.length===0||expected.length>2||sp.some(s=>s.status==='uncertain');
 const relations=[];for(const c of cf){const a=af[0];if(a)relations.push({from:a.id,to:c.id,type:'causes_consequence'});}
 const row={id:'td-'+split+'-'+all[split].length,split:split==='fresh'?'validation':split,family:'td-'+split+'-'+[...ids].sort().join('+'),root_families:ids,text,spans:sp,relations,expected,needs_review,category,provenance:'ai-authored-targeted-composition'};
 // No full-text leakage, no sealed examples. Roots within split reused intentionally.
 if(validate([row]).length)throw Error('row validation '+JSON.stringify(validate([row])));
 seen.add(k);all[split].push(row);return true;
}
for(const [split,factor] of [['train',6],['calibration',.5],['fresh',1]]){
 all[split]=[];const roots=src.filter(r=>r.split===split),ca=causes.filter(r=>r.split===split),rv=review.filter(r=>r.split===split);
 if(ds.some(d=>roots.filter(r=>r.d===d).length<5)||!ca.length||!rv.length)throw Error('source shortage '+split);
 const by=d=>roots.filter(r=>r.d===d),u=rv.filter(r=>r.role==='uncertain'),o=rv.filter(r=>r.role==='context');
 const f=(n,fn)=>{let m=0;for(let i=0;m<n&&i<50000;i++)if(fn(i))m++;if(m!==n)throw Error('quota failed '+split+' '+m+'/'+n);};
 const make=(cat,ss,ids,i,r=false)=>add(split,cat,ss,ids,i,r);
 for(const d of ds){f(20*factor,i=>{const p=pick(by(d));return make('single',[active(p)],[p.id],i);});f(20*factor,i=>{const p=pick(by(d)),q=pick(by(d).filter(r=>r.id!==p.id));return make('same_department',[active(p),active(q)],[p.id,q.id],i);});}
 for(const [d,e] of pairs)f(16*factor,i=>{const p=pick(by(d)),q=pick(by(e));return make('dual',shuffle([active(p),active(q)]),[p.id,q.id],i);});
 for(const cat of ['causal_only','causal_plus_independent'])f(120*factor,i=>{const p=pick(ca),a=active(p),c=spans(p.ed,'consequence',(i%2?pick(causConn[split]).trim()+' ':'')+p.effect);let ss=i%2?[a,c]:[c,a],ids=[p.id];if(cat.endsWith('independent')){const q=pick(by(pick(ds.filter(d=>d!==p.d))));ss=[...ss,active(q)];ids.push(q.id);}return make(cat,ss,ids,i);});
 for(const cat of ['negated','resolved'])f(120*factor,i=>{const d=pick(ds),e=pick(ds.filter(x=>x!==d)),p=pick(by(d)),q=pick(by(e)),a=active(q);const dec=spans(d,cat,pick(cat==='negated'?neg[split]:res[split])+p.text+pick(cat==='negated'?negEnd[split]:resEnd[split]));return make(cat,shuffle([dec,a]),[p.id,q.id],i);});
 // 120 multi-domain, balanced across 3,4,5,6; 120 other mandatory-review cases.
 for(const k of [3,4,5,6])f(30*factor,i=>{const dd=pick(comb(ds,k)),p=dd.map(d=>pick(by(d)));return make('multi_'+k,shuffle(p.map(active)),p.map(r=>r.id),i,true);});
 f(30*factor,i=>{const p=pick(u);return make('ambiguous',[spans('n','uncertain',p.text)],[p.id],i,true);});
 f(30*factor,i=>{const p=pick(o);return make('outscope',[cx(p.text)],[p.id],i,true);});
 f(30*factor,i=>{const p=pick(roots),q=pick(u);return make('active_plus_uncertain',shuffle([active(p),spans('n','uncertain',q.text)]),[p.id,q.id],i,true);});
 f(30*factor,i=>{const p=pick(roots),cat=i%2?'negated':'resolved',dec=spans(p.d,cat,pick(cat==='negated'?neg[split]:res[split])+p.text+pick(cat==='negated'?negEnd[split]:resEnd[split]));return make('no_active',[dec],[p.id],i,true);});
 if(all[split].length!==1200*factor)throw Error('size '+split+' '+all[split].length);
}
const train=[...baseTrain,...all.train],cal=[...baseCal,...all.calibration],fresh=all.fresh;
for(const [n,a] of Object.entries({train,calibration:cal,fresh})){const audit=auditSplit(a);if(audit.invalid||audit.duplicate_rows||audit.pii_like||audit.review_contract_violations||audit.over_limit)throw Error('integrity '+n);dump(n,a);}
const overlaps=[compareSplits(train,cal),compareSplits(train,fresh),compareSplits(cal,fresh)];
if(overlaps.some(r=>r.exact_overlap||r.family_overlap||r.label_conflicts))throw Error('cross split leakage');
const report={train:train.length,calibration:cal.length,fresh:fresh.length,new_train:all.train.length,new_calibration:all.calibration.length,excluded,counts:Object.fromEntries(Object.entries(all).map(([k,v])=>[k,Object.fromEntries([...new Set(v.map(r=>r.category))].map(c=>[c,v.filter(r=>r.category===c).length]))])),overlaps,training_on_old_challenge:false,private_holdout_accessed:false,limitations:'Synthetic controlled compositions share roots within splits; bounded near match diagnostic does not establish independent human performance.'};
save('manifest',report);console.log('TARGET_PREP '+JSON.stringify({train:report.train,calibration:report.calibration,fresh:report.fresh,counts:report.counts,near_overlap:overlaps.map(r=>r.near_duplicate),excluded}));
