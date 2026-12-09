import fs from 'node:fs';
import {singleFocus} from './run009_single_focus.mjs';
import {specialistPolicy,ORDER} from './run009_department_specialists.mjs';
const root=process.env.RUNNER_TEMP;
const model=JSON.parse(fs.readFileSync(root+'/repaired/retrained.json','utf8'));
const read=p=>fs.readFileSync(root+'/'+p,'utf8').trim().split('\n').map(JSON.parse);
const key=p=>p.review?'review':p.predicted.slice().sort().join('+');
const gold=r=>r.needs_review||!r.expected.length||r.expected.length>2?'review':r.expected.slice().sort().join('+');
const bucket=r=>gold(r)==='review'?'review':r.expected.length===1?'single':'dual';
const selection=read('historic/selection.jsonl');
const cache=rows=>rows.map(r=>({r,g:gold(r),base:key(singleFocus(r.text,model))}));
const sel=cache(selection);
const enabled=[];
const stageResults=[];
function tally(rows,enabled){
 const m={single:{n:0,correct:0,wrong:0,unnecessaryReview:0},dual:{n:0,correct:0,wrong:0,unnecessaryReview:0},review:{n:0,correct:0,missed:0},departments:{}};
 for(const {r,g,base} of rows){
  const p=enabled.length?key(specialistPolicy(r.text,model,enabled)):base;
  const b=bucket(r),ok=p===g,x=m[b];x.n++;x.correct+=+ok;
  if(!ok){if(b==='review')x.missed++;else if(p==='review')x.unnecessaryReview++;else x.wrong++;}
  if(b==='single'){const d=m.departments[g]??={n:0,correct:0,wrong:0,unnecessaryReview:0};d.n++;d.correct+=+ok;if(!ok)d[p==='review'?'unnecessaryReview':'wrong']++;}
 }
 return m;
}
// Compute each specialist's single-pass proposal on the selection partition,
// then evaluate cumulatively. Frozen evaluation partitions never select rules.
const proposals=sel.map(x=>({...x,proposed:key(specialistPolicy(x.r.text,model,ORDER))}));
let current=proposals.map(x=>x.base);
for(const d of ORDER){
 const next=proposals.map((x,i)=>x.proposed===d?x.proposed:current[i]);
 let gains=0,losses=0,newWrong=0,otherLoss=0,reviewLoss=0,dualLoss=0,n=0,before=0,after=0;
 for(let i=0;i<sel.length;i++){
  const x=sel[i],a=current[i],b=next[i];
  if(x.g===d){n++;before+=+(a===x.g);after+=+(b===x.g);}
  if(a!==x.g&&b===x.g)gains++;
  if(a===x.g&&b!==x.g){losses++;if(x.g!==d)otherLoss++;if(bucket(x.r)==='review')reviewLoss++;if(bucket(x.r)==='dual')dualLoss++;}
  if(a!==b&&b!==x.g&&b!=='review')newWrong++;
 }
 const accepted=after>before&&losses===0&&newWrong===0;
 if(accepted){enabled.push(d);current=next;}
 const record={department:d,n,before,proposedAfter:after,gains,losses,newWrong,otherLoss,reviewLoss,dualLoss,accepted};
 stageResults.push(record);console.log('DEPARTMENT_STAGE '+JSON.stringify(record));
}
const results={};for(const [name,path] of Object.entries({stress:'repaired/stress.jsonl',historic:'historic/historical.jsonl',fresh:'historic/fresh.jsonl',safety:'historic/safety.jsonl'})){
 const rows=cache(read(path)),base=tally(rows,[]),candidate=tally(rows,enabled),exploratory=tally(rows,ORDER);
 results[name]={base,candidate,exploratory};console.log('DEPARTMENT_EVAL '+JSON.stringify({name,base,candidate,exploratory}));
}
const report={research_only:true,enabled,stageResults,results,limitations:['Selection and evaluation use historical or synthetic development data, not independent citizen gold.','No release approval.','A department is not considered solved merely because a rule was accepted.']};
fs.mkdirSync('department-results',{recursive:true});fs.writeFileSync('department-results/report.json',JSON.stringify(report,null,2));console.log('DEPARTMENT_FINAL '+JSON.stringify({enabled,stages:stageResults.length}));
