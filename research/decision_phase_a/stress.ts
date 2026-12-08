import {decidePhaseA,type Decision} from "./engine.ts";
import {assessComplaintDraft,type DepartmentId,type V11ModelArtifact} from "../../supabase/functions/_shared/v11-engine.ts";
import model from "../../supabase/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
const artifact=model as unknown as V11ModelArtifact;
type Split="calibration"|"evaluation";
type Expected=DepartmentId[]|"defer";
type Example={id:string;split:Split;bucket:string;text:string;expected:Expected};
const depts:DepartmentId[]=["kmc","kwsc","kelectric","ssgc","sswmb","sbca"];
// These families are deliberately disjoint in sentence form, but both were
// authored for this experiment. Neither constitutes real independent ground truth.
const statements:Record<Split,Record<DepartmentId,string[]>>={
calibration:{
 kmc:["Gali ki sarak toot gayi hai","Footpath par gehre gaddhe ban gaye hain"],
 kwsc:["Pani ki main pipeline leak kar rahi hai","Sewer line band hai aur ganda pani nikal raha hai"],
 kelectric:["Hamare mohallay mein bijli band hai","Bijli ka taar toot kar latak raha hai"],
 ssgc:["Gas ki supply band hai","Gas ka pressure bahut kam hai"],
 sswmb:["Gali mein kachra jama hai","Garbage ke dher se badbu aa rahi hai"],
 sbca:["Ghair qanooni tameer ho rahi hai","Building ka illegal floor ban raha hai"],
},
evaluation:{
 kmc:["Street number 8 par potholes ki wajah se gaariyan phans rahi hain","Sarak dhans gayi hai, chalna mushkil hai"],
 kwsc:["Water main burst ho gayi hai aur pani beh raha hai","Manhole choke hai aur sewage overflow ho raha hai"],
 kelectric:["Transformer kharab hai is liye poora block andhere mein hai","Hamari street mein electric cable toot gayi hai"],
 ssgc:["Natural gas nahi aa rahi, chulha thanda hai","Sui gas ka pressure itna kam hai ke khana nahi pakta"],
 sswmb:["Kachray ka dher raste ko rok raha hai, collection nahi hui","Municipal garbage bin overflow kar raha hai"],
 sbca:["Baghair approval building ka extra floor banaya ja raha hai","Illegal construction bina permission chal rahi hai"],
}};
const names:Record<DepartmentId,string>={kmc:"sarak",kwsc:"pani ki pipeline",kelectric:"bijli",ssgc:"gas",sswmb:"kachra collection",sbca:"building construction"};
const denied:Record<Split,(name:string)=>string>={
 calibration:n=>n+" ka koi masla nahi hai",
 evaluation:n=>"Ham "+n+" ki complaint nahi kar rahe, wo bilkul theek hai",
};
const resolved:Record<Split,(name:string)=>string>={
 calibration:n=>"Pehle "+n+" ka masla tha ab theek ho gaya hai",
 evaluation:n=>n+" ka purana masla repair ho chuka hai",
};
function sorted(ds:DepartmentId[]){return [...new Set(ds)].sort();}
export function build(split:Split):Example[]{
  const rows:Example[]=[];
  const add=(bucket:string,text:string,expected:Expected)=>rows.push({id:split[0]+"-"+bucket+"-"+rows.length,split,bucket,text,expected:expected==="defer"?expected:sorted(expected)});
  const pre=split==="calibration"?"Assalam o alaikum, please meri complaint note karein. ":"Main kai din se parishan hun aur local office ko bhi bata chuka hun. ";
  const sep=split==="calibration"?". Aur alag se ":". In addition, ";
  const contrast=split==="calibration"?", lekin ":". However, ";
  for(const d of depts){
    for(const phrase of statements[split][d]){
      add("single",phrase+".",[d]);
      add("preamble",pre+phrase+".",[d]);
      add("repeat",phrase+sep+statements[split][d][0]+".",[d]);
    }
    for(const other of depts.filter(x=>x!==d)){
      for(let i=0;i<2;i++){
        const a=statements[split][d][i],b=statements[split][other][1-i];
        add("dual_explicit",pre+a+sep+b+".",[d,other]);
        add("dual_plain",a+(split==="calibration"?" aur ":"; plus ")+b+".",[d,other]);
        add("negated",denied[split](names[d])+contrast+b+".",[other]);
        add("resolved",resolved[split](names[d])+sep+b+".",[other]);
        // An unqualified historical problem is deliberately ambiguous.
        add("historical_uncertain","Pehle "+names[d]+" ka masla tha"+sep+b+".","defer");
      }
    }
  }
  for(const d of depts){
    const a=statements[split][d][0];
    add("incomplete",a+sep+(split==="calibration"?"doosra masla":"something else is also wrong"),"defer");
    add("incomplete",a+sep.trim(),"defer");
    for(const b of depts.filter(x=>x!==d)){
      for(const c of depts.filter(x=>x!==d&&x!==b)){
        // Use each unordered triple just once in each split.
        if(!(d<b&&b<c))continue;
        add("over_cap",statements[split][d][0]+sep+statements[split][b][0]+sep+statements[split][c][0]+".","defer");
      }
    }
  }
  const causes: {root:DepartmentId;text:string}[]=split==="calibration"?[
    {root:"kelectric",text:"Bijli band hai jis ki wajah se pani ki motor band hai"},
    {root:"kwsc",text:"Pani ki pipe leak ho rahi hai jis ki wajah se sarak par pani jama hai"},
  ]:[
    {root:"kelectric",text:"Transformer kharab hai is wajah se water pump nahi chal raha"},
    {root:"kwsc",text:"Water pipeline burst hai us ki wajah se road par pani beh raha hai"},
  ];
  for(const cause of causes){
    add("causal",cause.text+".",[cause.root]);
    for(const d of depts.filter(x=>x!==cause.root)){
      for(const b of statements[split][d])add("causal_independent",cause.text+sep+b+".",[cause.root,d]);
    }
  }
  for(const t of split==="calibration"?[
    "Mera masla hal kar do mujhe bohat pareshani hai",
    "Mujhe pata nahi complaint kis department ki hai",
    "Padosi ke saath personal paise ka jhagra hai",
  ]:[
    "Koi meri madad kare, kuch samajh nahi aa raha",
    "I have a complaint but cannot describe the issue",
    "Mera landlord rent ke paise par jhagra kar raha hai",
  ])add("vague_private",t,"defer");
  return rows;
}
type Result={state:string;departments:DepartmentId[]};
type Row={id:string;bucket:string;expected:Expected;baseline:Result;candidate:Result;reason:string;confidence:string;baselineCorrect:boolean;candidateCorrect:boolean;baselineMs:number;candidateMs:number};
const correct=(expected:Expected,r:Result)=>expected==="defer"?r.state==="review"||r.state==="ask":r.state==="ready"&&JSON.stringify(expected)===JSON.stringify(r.departments);
const percentile=(xs:number[],q:number)=>{const a=[...xs].sort((a,b)=>a-b);return a.length?a[Math.min(a.length-1,Math.ceil(a.length*q)-1)]:null;};
function evaluate(examples:Example[]):Row[]{
  return examples.map(e=>{
    const t=performance.now();const b=assessComplaintDraft(e.text,artifact);const baselineMs=performance.now()-t;
    const baseline:Result={state:b.state,departments:b.state==="ready"?sorted(b.departments):[]};
    const s=performance.now();const d:Decision=decidePhaseA(e.text,artifact);const candidateMs=performance.now()-s;
    const candidate:Result={state:d.state,departments:d.departments};
    if(candidate.departments.length>2||(candidate.state!=="ready"&&candidate.departments.length))throw Error("unsafe output "+e.id);
    return {id:e.id,bucket:e.bucket,expected:e.expected,baseline,candidate,reason:d.reason,confidence:d.confidence,baselineCorrect:correct(e.expected,baseline),candidateCorrect:correct(e.expected,candidate),baselineMs,candidateMs};
  });
}
function metrics(rows:Row[],key:"baseline"|"candidate"){
  const ready=rows.filter(r=>r[key].state==="ready");
  const defers=rows.filter(r=>r.expected==="defer");
  const isCorrect=(r:Row)=>key==="baseline"?r.baselineCorrect:r.candidateCorrect;
  const latency=rows.map(r=>key==="baseline"?r.baselineMs:r.candidateMs);
  return {n:rows.length,correct:rows.filter(isCorrect).length,ready:ready.length,correctReady:ready.filter(isCorrect).length,wrongReady:ready.filter(r=>!isCorrect(r)).length,requiredDefer:defers.length,correctDefer:defers.filter(isCorrect).length,p50Ms:percentile(latency,.5),p95Ms:percentile(latency,.95)};
}
// Bin by observable decision evidence, not true label or raw TF-IDF score.
// Wilson interval bounds are descriptive of this synthetic population only.
function lower95(n:number,k:number){if(!n)return 0;const p=k/n,z=1.959963984540054;return (p+z*z/(2*n)-z*Math.sqrt((p*(1-p)+z*z/(4*n))/n))/(1+z*z/n);}
const group=(r:Row)=>r.confidence+":"+r.candidate.departments.length+":"+(r.reason==="EXPLICIT_RESOLVED_PROOF"?"historical":r.reason==="RECOVERED_EXPLICIT_INDEPENDENT"?"recovered":r.reason==="LEXICAL_GROUNDING_PROOF"?"lexical":"baseline");
function fit(rows:Row[]){
  const ready=rows.filter(r=>r.candidate.state==="ready");
  return Object.fromEntries([...new Set(ready.map(group))].map(key=>{
    const subset=ready.filter(r=>group(r)===key),n=subset.length,k=subset.filter(r=>r.candidateCorrect).length;
    const lower=lower95(n,k);
    return [key,{n,k,empiricalPrecision:k/n,lower95:lower,eligible:n>=50&&lower>=.95}];
  }));
}
function calibrationEvaluation(rows:Row[],bins:ReturnType<typeof fit>){
  const ready=rows.filter(r=>r.candidate.state==="ready");
  const known=ready.filter(r=>bins[group(r)]!==undefined);
  const eligible=known.filter(r=>bins[group(r)].eligible);
  const brier=known.length?known.reduce((s,r)=>s+(bins[group(r)].empiricalPrecision-Number(r.candidateCorrect))**2,0)/known.length:null;
  return {ready:ready.length,known:known.length,eligible:eligible.length,correctEligible:eligible.filter(r=>r.candidateCorrect).length,brier,
    groups:Object.fromEntries([...new Set(ready.map(group))].map(g=>{const subset=ready.filter(r=>group(r)===g),n=subset.length,k=subset.filter(r=>r.candidateCorrect).length;return [g,{n,k,precision:k/n,calibration:bins[g]??null}];}))};
}
if(import.meta.main){
  const c=build("calibration"),e=build("evaluation");
  const texts=new Set(c.map(r=>r.text));
  const overlap=e.filter(r=>texts.has(r.text));
  if(overlap.length)throw Error("calibration/evaluation text leakage: "+overlap.length);
  // Warm up the same frozen inference path before measuring.
  decidePhaseA(c[0].text,artifact);assessComplaintDraft(c[0].text,artifact);
  const memoryBefore=Deno.memoryUsage().rss;
  const calibration=evaluate(c);const evaluation=evaluate(e);
  const bins=fit(calibration);
  const byBucket=Object.fromEntries([...new Set(evaluation.map(r=>r.bucket))].map(b=>{const rows=evaluation.filter(r=>r.bucket===b);return [b,{baseline:metrics(rows,"baseline"),candidate:metrics(rows,"candidate")}];}));
  console.log(JSON.stringify({scope:"same-author synthetic disjoint-text and template-family split; not independent real-world validation",calibration:{baseline:metrics(calibration,"baseline"),candidate:metrics(calibration,"candidate"),bins},evaluation:{baseline:metrics(evaluation,"baseline"),candidate:metrics(evaluation,"candidate"),byBucket,confidenceCalibration:calibrationEvaluation(evaluation,bins)},rssBefore:memoryBefore,rssAfter:Deno.memoryUsage().rss,rows:evaluation},null,2));
}
