import {decidePhaseA, independentSegments, evidenceStatus, explicitCompletedRepair} from "./engine.ts";
import {projectComplaint,mapInterval} from "./projection.ts";
import {assessComplaintDraft,type DepartmentId,type V11ModelArtifact,type IssueCandidate} from "../../supabase/functions/_shared/v11-engine.ts";
import model from "../../supabase/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
const artifact=model as unknown as V11ModelArtifact;
function assert(ok:unknown,msg:string){if(!ok)throw Error(msg);}
function equal(a:unknown,b:unknown,msg:string){assert(JSON.stringify(a)===JSON.stringify(b),msg+": "+JSON.stringify(a)+" != "+JSON.stringify(b));}
type Case={id:string;bucket:string;text:string;expected:DepartmentId[]|"defer"};
export const cases:Case[]=[
{id:"s01",bucket:"single",text:"Hamari gali ki sarak toot gayi hai aur gehre gaddhe hain.",expected:["kmc"]},
{id:"s02",bucket:"single",text:"Pani ki main pipeline leak kar rahi hai.",expected:["kwsc"]},
{id:"s03",bucket:"single",text:"Hamare ilaqe mein bijli band hai.",expected:["kelectric"]},
{id:"s04",bucket:"single",text:"Gas ki supply band hai aur chulha nahi jal raha.",expected:["ssgc"]},
{id:"s05",bucket:"single",text:"Gali mein kachra jama hai koi uthata nahi.",expected:["sswmb"]},
{id:"s06",bucket:"single",text:"Mohalle mein ghair qanooni tameer ho rahi hai.",expected:["sbca"]},
{id:"d01",bucket:"dual",text:"Sarak par gaddhe hain aur alag se pani ki pipeline leak kar rahi hai.",expected:["kmc","kwsc"]},
{id:"d02",bucket:"dual",text:"Bijli band hai. Is ke ilawa gali mein kachra jama hai.",expected:["kelectric","sswmb"]},
{id:"d03",bucket:"dual",text:"Gas supply band hai. Separately, the road has deep potholes.",expected:["kmc","ssgc"]},
{id:"d04",bucket:"dual",text:"Gali mein sewer overflow ho raha hai; another issue is illegal building construction.",expected:["kwsc","sbca"]},
{id:"d05",bucket:"dual",text:"Kachra jama hai aur gas ki supply band hai.",expected:["ssgc","sswmb"]},
{id:"d06",bucket:"dual",text:"Road has potholes. Independently, the electric wire is broken.",expected:["kelectric","kmc"]},
{id:"c01",bucket:"causal",text:"Bijli band hai jis ki wajah se pani ki motor nahi chal rahi.",expected:["kelectric"]},
{id:"c02",bucket:"causal",text:"Bijli band hai is wajah se water pump band hai.",expected:["kelectric"]},
{id:"c03",bucket:"causal_independent",text:"Bijli band hai jis ki wajah se motor band hai, aur alag se gas supply band hai.",expected:["kelectric","ssgc"]},
{id:"c04",bucket:"causal_independent",text:"Pani ki pipe leak kar rahi hai jis ki wajah se sarak par pani hai. Alag se kachra jama hai.",expected:["kwsc","sswmb"]},
{id:"c05",bucket:"causal_independent",text:"Bijli band hai is wajah se pani ki motor band hai. Separately the water pipeline is leaking.",expected:["kelectric","kwsc"]},
{id:"n01",bucket:"negated",text:"Gas ka koi masla nahi hai lekin sarak toot gayi hai.",expected:["kmc"]},
{id:"n02",bucket:"negated",text:"Bijli ka koi masla nahi hai. Gali mein kachra jama hai.",expected:["sswmb"]},
{id:"n03",bucket:"negated",text:"Road kharab nahi hai. Pani ki supply band hai.",expected:["kwsc"]},
{id:"h01",bucket:"resolved",text:"Pehle gas band thi ab theek ho gayi hai. Alag se road toot gayi hai.",expected:["kmc"]},
{id:"h02",bucket:"resolved",text:"Pani ki pipeline pehle leak thi ab repair ho gayi hai. Alag se kachra jama hai.",expected:["sswmb"]},
{id:"h03",bucket:"resolved",text:"Bijli ka masla solve ho gaya hai; magar gas supply band hai.",expected:["ssgc"]},
{id:"x01",bucket:"mandatory_review",text:"Sarak toot gayi hai. Alag se gas supply band hai. Alag se kachra jama hai.",expected:"defer"},
{id:"x02",bucket:"mandatory_review",text:"Please hamara masla hal karo.",expected:"defer"},
{id:"x03",bucket:"mandatory_review",text:"Bijli band hai aur alag se",expected:"defer"},
{id:"x04",bucket:"mandatory_review",text:"Mera kirayedar paise nahi de raha.",expected:"defer"},
{id:"x05",bucket:"mandatory_review",text:"Sarak par gaddhe hain; another issue is something is wrong.",expected:"defer"},
{id:"x06",bucket:"mandatory_review",text:"Gas supply band hai. Alag se pani ki pipeline leak hai. Alag se illegal construction ho rahi hai.",expected:"defer"},
{id:"l01",bucket:"context",text:"Bijli ke pole ke paas kachra jama hai.",expected:["sswmb"]},
{id:"l02",bucket:"context",text:"Water pump chowrangi par sarak toot gayi hai.",expected:["kmc"]},
{id:"r01",bucket:"repeat",text:"Road toot gayi hai. Alag se doosri gali ki road par gaddhe hain.",expected:["kmc"]},
];
function baseRoute(text:string){
  const b=assessComplaintDraft(text,artifact);
  return b.state==="ready"?{state:"ready",departments:[...new Set(b.departments)].sort()}: {state:b.state,departments:[]};
}
function correct(expected:Case["expected"], actual:{state:string;departments:DepartmentId[]}){
  return expected==="defer"?actual.state==="review"||actual.state==="ask":actual.state==="ready"&&JSON.stringify([...expected].sort())===JSON.stringify(actual.departments);
}
Deno.test("independent boundaries preserve source offsets and causal clauses",()=>{
  const s="Bijli band hai jis ki wajah se motor band hai. Alag se gas band hai";
  const parts=independentSegments(s);
  equal(parts.length,2,"segment count");
  assert(parts[0].text.includes("jis ki wajah se"),"causal connector split");
  for(const p of parts)equal(s.slice(p.start,p.end),p.text,"offsets");
  equal(independentSegments("Road toot gayi aur pani band hai").length,1,"ordinary conjunction not forced");
});
Deno.test("evidence state prioritizes resolved, negation, consequence and context",()=>{
  const base={is_actionable:true,mention_type:"actionable_defect",defect_evidence:["x"]} as IssueCandidate;
  equal(evidenceStatus(base),"active","active");
  equal(evidenceStatus({...base,is_historical_or_resolved:true}),"resolved","resolved");
  equal(evidenceStatus({...base,negation_scope:true}),"negated","negated");
  equal(evidenceStatus({...base,causal_relationship:"consequence_of_root"}),"consequence","cause");
  equal(evidenceStatus({...base,is_contextual_landmark:true}),"context","landmark");
});
Deno.test("completed-repair proof requires affirmative terminal evidence",()=>{
  for(const t of ["Pehle gas band thi ab theek ho gayi hai.","Bijli ka masla solve ho gaya hai;","Pani ki pipe repair ho chuki hai."])assert(explicitCompletedRepair(t),t);
  for(const t of ["Pehle gas band thi","Gas theek ho gayi hai?","Gas shayad theek ho gayi hai","Gas theek nahi ho gayi hai","Gas theek ho gayi hai lekin phir band hai","Officer ne kaha gas theek ho gayi hai","Agar gas theek ho gayi hai"])assert(!explicitCompletedRepair(t),t);
});
Deno.test("linguistic projection preserves source ranges and asset ownership",()=>{
  const raw="Road kharab nahi hai. Electric wire is broken.";
  const p=projectComplaint(raw);
  assert(p.text.includes("Road ka masla nahi hai")&&p.text.includes("electric wire toot"),"expected projection");
  equal(mapInterval(p,0,p.text.length),[0,raw.length],"full map");
  const ix=p.text.indexOf("electric wire toot");
  const mapped=mapInterval(p,ix,ix+"electric wire toot".length)!;
  equal(raw.slice(mapped[0],mapped[1]),"Electric wire is broken","mapped evidence");
  equal(projectComplaint("gas pipeline is leaking").text,"gas pipeline is leaking","gas must not become water");
  equal(projectComplaint("water is not leaking").text,"water is not leaking","preserve denial");
  equal(projectComplaint("Pani nahi aa raha").text,"Pani nahi aa raha","preserve active outage");
});
Deno.test("input bounds and no leaked free text in response",()=>{
  equal(decidePhaseA("",artifact).state,"invalid","empty");
  equal(decidePhaseA("x".repeat(8193),artifact).state,"invalid","length");
  equal(decidePhaseA("x ".repeat(201),artifact).state,"invalid","words");
  equal(decidePhaseA("road\u0000broken",artifact).state,"invalid","control");
  const result=decidePhaseA("MY_PRIVATE_MARKER 03001234567 road has potholes",artifact);
  assert(!JSON.stringify(result).includes("MY_PRIVATE_MARKER")&&!JSON.stringify(result).includes("03001234567"),"raw complaint in result");
});
Deno.test("safe decision invariants across every fixture",()=>{
  for(const c of cases){
    const b=baseRoute(c.text), d=decidePhaseA(c.text,artifact);
    assert(d.departments.length<=2,c.id+" cap");
    assert(d.state==="ready"||d.departments.length===0,c.id+" nonready route");
    assert(b.state==="ready"||d.state!=="ready"||(b.state==="ask"&&(d.reason==="EXPLICIT_RESOLVED_PROOF"||d.reason==="LEXICAL_GROUNDING_PROOF")),c.id+" baseline protection bypass");
    assert(d.state!=="ready"||d.departments.every(x=>d.evidence.some(e=>e.department===x&&e.status==="active")),c.id+" ungrounded route");
    assert(d.evidence.every(e=>e.start>=0&&e.end<=c.text.trim().length&&e.start<=e.end),c.id+" invalid offset");
    equal(decidePhaseA(c.text,artifact),d,c.id+" nondeterminism");
  }
});
Deno.test("three independently actionable departments do not autoroute",()=>{
  const d=decidePhaseA(cases.find(c=>c.id==="x01")!.text,artifact);
  assert(d.state!=="ready","three-department route");
});
Deno.test("too many explicit clauses cannot autoroute",()=>{
  const d=decidePhaseA(Array(14).fill("road has potholes").join(" Alag se "),artifact);
  assert(d.state!=="ready","segment cap");
});
export function benchmark(){
  const rows=cases.map(c=>{
    const t=performance.now();const baseline=baseRoute(c.text);const baselineMs=performance.now()-t;
    const s=performance.now();const candidate=decidePhaseA(c.text,artifact);const candidateMs=performance.now()-s;
    return {id:c.id,bucket:c.bucket,expected:c.expected,baseline,candidate:{state:candidate.state,departments:candidate.departments,proposed:candidate.proposed,reason:candidate.reason,confidence:candidate.confidence},baselineCorrect:correct(c.expected,baseline),candidateCorrect:correct(c.expected,candidate),baselineMs,candidateMs};
  });
  const summary=Object.fromEntries([...new Set(cases.map(c=>c.bucket))].map(bucket=>{
    const subset=rows.filter(r=>r.bucket===bucket);return [bucket,{n:subset.length,baselineCorrect:subset.filter(r=>r.baselineCorrect).length,candidateCorrect:subset.filter(r=>r.candidateCorrect).length,baselineReady:subset.filter(r=>r.baseline.state==="ready").length,candidateReady:subset.filter(r=>r.candidate.state==="ready").length}];
  }));
  return {scope:"author-written development fixtures; not an independent holdout or real-world accuracy estimate",n:rows.length,baselineCorrect:rows.filter(r=>r.baselineCorrect).length,candidateCorrect:rows.filter(r=>r.candidateCorrect).length,summary,rows};
}
if(import.meta.main)console.log(JSON.stringify(benchmark(),null,2));
