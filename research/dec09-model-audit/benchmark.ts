import {decideV6 as chainCandidate} from "./live/functions/submit-classified-complaint/v6_bundle/decision_v6/graph_engine_chain.ts";
import {decideV6 as repaired,normalizeV6 as normalizeRepaired} from "./live/functions/submit-classified-complaint/v6_bundle/decision_v6/graph_engine_repair.ts";
import {normalizeV6} from "./live/functions/submit-classified-complaint/v6_bundle/decision_v6/concepts.ts";
import cases from "./fixtures.json" with {type:"json"};
import * as legacy from "./live/functions/_shared/v11-engine.ts";
import art from "./live/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
import {decideV6,parseScopes,ownership} from "./live/functions/submit-classified-complaint/v6_bundle/decision_v6/graph_engine.ts";
import {v6Gate} from "./live/functions/submit-classified-complaint/v6_bundle/gate.ts";
import {applyV30_1RoutingGuard} from "./live/functions/_shared/v30_1-routing-guard.ts";
import * as old from "../../supabase/functions/_shared/v11-engine.ts";
import {decideGraph} from "./v5/graph_engine.ts";
import {initialize,classify} from "./live/functions/submit-classified-complaint/final20k-runtime.ts";
type Decision={labels:string[],review:boolean,reason?:string};
const methods:Record<string,(t:string)=>Decision>={};
const errors:Record<string,string>={};
const decide=(text:string,e:any,a:any):Decision=>{const d=e.assessComplaintDraft(text,a);return {labels:d.state==="ready"?d.departments:[],review:d.state!=="ready"||d.departments.length>2,reason:d.reason??d.prediction?.reviewReason??d.state}};
methods["deployed V11"]=t=>decide(t,legacy,art);
methods["deployed V6"]=t=>{const d=decideV6(t);return {labels:d.departments,review:d.state!=="ready",reason:d.reason}};
methods["live combined"]=t=>{const d=decide(t,legacy,art),g=applyV30_1RoutingGuard(t,d.labels as any,undefined),ds=g.hold?[]:d.labels,v=v6Gate(t,ds,d.review||g.hold);return {labels:ds,review:v.status!=="agree",reason:v.status}};
methods["V11 + guard only"]=t=>{const d=decide(t,legacy,art),g=applyV30_1RoutingGuard(t,d.labels as any,undefined);return {...d,review:d.review||g.hold,reason:g.reason??d.reason}};
methods["V6 + guard only"]=t=>{const d=decideV6(t),g=applyV30_1RoutingGuard(t,d.departments,undefined);return {labels:d.departments,review:d.state!=="ready"||g.hold,reason:g.reason??d.reason}};
methods["agreement without guard"]=t=>{const d=decide(t,legacy,art),v=v6Gate(t,d.labels,d.review);return {labels:d.labels,review:v.status!=="agree",reason:v.status}};
methods["V6 normalization + causal repair"]=t=>{const d=repaired(t);return {labels:d.departments,review:d.state!=="ready",reason:d.reason}};
methods["V6 repair + guard"]=t=>{const d=repaired(t),g=applyV30_1RoutingGuard(t,d.departments,undefined);return {labels:d.departments,review:d.state!=="ready"||g.hold,reason:g.reason??d.reason}};
methods["V6 postposed chain + scoped guard"]=t=>{const d=chainCandidate(t),g=applyV30_1RoutingGuard(t,d.departments,undefined);const explained=new Set(d.scopes.filter(s=>s.role==="active"||s.role==="consequence").flatMap(s=>s.owners));const exception=d.state==="ready"&&d.reason==="POSTPOSED_CAUSAL_CHAIN"&&g.reason==="THREE_OR_MORE_POSSIBLE_DOMAINS"&&g.reviewCandidates.every(x=>explained.has(x))&&!/\b(?:teen|3|char|chaar|4|five|paanch|5|six|6)\s+(?:alag\s+|independent\s+|separate\s+)?(?:issues?|problems?|masl\w*|shikayat\w*)\b/iu.test(t);return {labels:d.departments,review:d.state!=="ready"||(g.hold&&!exception),reason:exception?"EXPLICIT_CHAIN_ALL_DOMAINS_EXPLAINED":g.reason??d.reason}};
methods["V5"]=t=>{const d=decideGraph(t);return {labels:d.departments,review:d.state!=="ready",reason:d.reason}};
methods["repository V11/live weights"]=t=>decide(t,old,art);
for(const [name,p] of [["Run004","../../data/v11/curriculum_runs/run_004/candidate_model.json"],["Run006","../../data/v11/curriculum_runs/run_006/candidate_model.json"],["Registry candidate","../../tools/ai_factory/registry/candidate_model.json"]]){try{const a=JSON.parse(await Deno.readTextFile(new URL(p,import.meta.url)));methods[name]=t=>decide(t,old,a)}catch(e){errors[name]=String(e)}}
for(const v of ["2","4","5","6"]){try{const e=await import("../../src/services/v13_"+v+"/v13_"+v+"_engine.ts");methods["V13."+v]=t=>{const d=e["assessComplaintDraftV13_"+v](t,art);return {labels:d.state==="ready"?d.departments:[],review:d.state!=="ready"||d.departments.length>2,reason:d.reason??d.state}}}catch(e){errors["V13."+v]=String(e)}}
try{const m=await import("../../src/services/multiLabelClassifier.ts");methods["V10"]=t=>{const d=m.classifyMultiLabel(t,{hasLocation:true});return {labels:d.departments,review:d.needsReview||d.departments.length>2,reason:d.reviewReason}}}catch(e){errors.V10=String(e)}
try{await initialize();methods["Final20K"]=t=>{const d=classify(t);return {labels:d.predicted,review:d.review,reason:"neural"}}}catch(e){errors.Final20K=String(e)}
// Exact branch snapshots, populated by the historical inventory job.
try{
 for(const item of JSON.parse(await Deno.readTextFile("historical-inventory.json")).snapshots){
  for(const [engine,entry,fn] of [["phaseA","research/decision_phase_a/engine.ts","decidePhaseA"],["V5","research/decision_v5/graph_engine.ts","decideGraph"],["V6","research/decision_v6/graph_engine.ts","decideV6"]]){
   const name=item.branch+" / "+engine;
   try{const p=item.directory+"/"+entry;await Deno.stat(p);const mod=await import("file://"+p);const a=JSON.parse(await Deno.readTextFile(item.directory+"/supabase/functions/submit-classified-complaint/v11_model.json"));if(typeof mod[fn]!=="function")throw Error("export missing");methods[name]=t=>{const d=mod[fn](t,a);return {labels:d.departments??[],review:d.state!=="ready",reason:d.reason}}}catch(e){errors[name]=String(e)}
  }
 }
}catch(e){errors["historical inventory"]=String(e)}
const results:Record<string,unknown>={};
const fresh=[
{bucket:"single",expected:["kelectric"],text:"raat ke do baje se meter ki screen bujhi hui hai aur poora ghar andhere mein hai"},
{bucket:"single",expected:["kwsc"],text:"nal kholo to sirf hawa nikalti hai poori gali mein yahi haal hai"},
{bucket:"single",expected:["ssgc"],text:"choolha jalate hi shola bujh jata hai, poore block ka yehi haal hai"},
{bucket:"single",expected:["kmc"],text:"school jane wali sarak ka beech wala hissa baith gaya hai"},
{bucket:"single",expected:["sswmb"],text:"mohalle ki safai gaari teen din se hamari gali chhor kar ja rahi hai"},
{bucket:"single",expected:["sbca"],text:"sealed plot pe malik ne dobara bina ijazat manzil banana shuru kar di"},
{bucket:"dual",expected:["kelectric","kwsc"],text:"feeder baar baar band ho raha hai; doosri baat main pipe se pani sadak par beh raha hai"},
{bucket:"dual",expected:["kmc","sswmb"],text:"gali ka raasta dhans gaya hai. safai wali gaari bhi kachray ka dher chhor jati hai"},
{bucket:"dual",expected:["sbca","ssgc"],text:"plaza ki extra manzil bina naqshay ke ban rahi hai, is se alag gali ke gas meter se hiss ki awaz hai"},
{bucket:"dual",expected:["kelectric","sswmb"],text:"utility pole se taar latak raha hai aur mohallay ka kooda uthaya nahi ja raha"},
{bucket:"dual",expected:["kwsc","ssgc"],text:"sewer ka pani ghar mein wapas aa raha hai; gas ka pressure bhi poore block mein khatam hai"},
{bucket:"dual",expected:["kmc","sbca"],text:"footpath toot chuka hai aur samne wali imarat mein ghair qanooni extension chal rahi hai"},
{bucket:"causal",expected:["kelectric"],text:"feeder ki kharabi se pump ruk gaya is liye hamari tanki khali hai"},
{bucket:"causal",expected:["kwsc"],text:"sewer overflow ki badboo ke sabab ghar ke bahar baithna mushkil hai"},
{bucket:"causal_independent",expected:["kelectric","kmc"],text:"bijli ki bandish se motor nahi chalti. is se alag pul ki satah toot gayi hai"},
{bucket:"causal_independent",expected:["ssgc","sswmb"],text:"gas na hone ke sabab khana nahi bana. alag masla ye hai ke gali ka kooda jama hai"},
{bucket:"negated",expected:["kwsc"],text:"bijli ki koi shikayat nahi hai, nalon mein pani bilkul nahi mil raha"},
{bucket:"negated",expected:["kmc"],text:"kachra roz uth jata hai, meri shikayat to footpath tootne ki hai"},
{bucket:"negated",expected:["ssgc"],text:"pani ki supply theek hai magar chulhe mein gas ka pressure nahi"},
{bucket:"resolved",expected:["sswmb"],text:"kal feeder theek kar diya gaya tha. ab sirf kooda nahi uthaya ja raha"},
{bucket:"resolved",expected:["sbca"],text:"sewer team ne blockage khol diya, lekin ghair qanooni tameer abhi jari hai"},
{bucket:"resolved",expected:["kwsc"],text:"gas ka pressure wapas aa chuka hai magar ab tak public pani ki supply nahi aayi"},
{bucket:"mandatory_review",expected:[],text:"feeder kharab hai, sewer ubal raha hai aur kooda bhi nahi uthaya"},
{bucket:"mandatory_review",expected:[],text:"bhai masla hal kar do, tafseel baad mein dunga"},
{bucket:"mandatory_review",expected:[],text:"shayad meter kharab hai ya andar ki wiring ka issue hai, abhi pata nahi"},
{bucket:"mandatory_review",expected:[],text:"meri private wifi service bar bar disconnect hoti hai"}
];
const diagnosticCases=[
["short original","light ni arhi"],["short expanded","light nahi aa rahi"],["short second","light nhi aarahi"],
["causal original",cases.find(c=>/PRIVATE ADDRESS REDACTED/.test(c.text))!.text],
["causal placeholders removed",cases.find(c=>/PRIVATE ADDRESS REDACTED/.test(c.text))!.text.replace(/\[NAME REDACTED\]|\[PRIVATE ADDRESS REDACTED\]/g,"")],
["causal isolated","bijli band hone ki wajah se ghar ki pani ki motor nahi chalti"],
["causal spelling expanded","mere ghar me kal raat se pani nahi aa raha kyun ke kal se light nahi aa rahi. pani na hone ki wajah se ghar me kachra jama ho gaya hai"],
["causal power clause","kal se light nahi aa rahi"],
["causal independent contrast","kal se light nahi aa rahi aur alag se municipal kachra bhi nahi uthaya ja raha"]
] as const;
for(const [name,t] of diagnosticCases){const normalized=normalizeV6(t),parsed=parseScopes(t),d=decideV6(t);console.log("TRACE "+JSON.stringify({name,text:t,normalized,repairedNormalized:normalizeRepaired(t),repaired:repaired(t),owners:ownership(normalized),scopes:parsed.scopes,reviewReason:parsed.reviewReason,decision:d,legacy:decide(t,legacy,art)}));}
const independent=[
{bucket:"single",expected:["kelectric"],text:"hamaray flat mein raat bhar se batti nahi hai, gali ke sab ghar andheray mein hain"},
{bucket:"single",expected:["kwsc"],text:"water valve se lagatar pani ris raha hai"},
{bucket:"single",expected:["ssgc"],text:"gas regulator se seeti ki awaz ke sath boo arahi hai"},
{bucket:"single",expected:["kmc"],text:"pedestrian bridge ki railing toot kar latak rahi hai"},
{bucket:"single",expected:["sswmb"],text:"mohalle ka dustbin overflow ho raha hai"},
{bucket:"single",expected:["sbca"],text:"builder approved plan ke baghair basement khod raha hai"},
{bucket:"dual",expected:["kelectric","kmc"],text:"phase bar bar trip karta hai; alag se park ka footpath toot gaya hai"},
{bucket:"dual",expected:["kwsc","sswmb"],text:"manhole se sewage bahar aa raha hai aur alag se dumpster bhara hua hai"},
{bucket:"dual",expected:["sbca","ssgc"],text:"unauthorized floor construction chal rahi hai. doosri taraf gas regulator leak kar raha hai"},
{bucket:"dual",expected:["kmc","ssgc"],text:"traffic signal kharab hai. gas pressure bhi zero hai"},
{bucket:"dual",expected:["kelectric","sbca"],text:"feeder damaged hai; builder ne illegal extension bana di"},
{bucket:"dual",expected:["kwsc","ssgc"],text:"pani ki supply ni arhi aur gas ki supply bhi ni arhi"},
{bucket:"causal",expected:["kelectric"],text:"feeder fault hone ki wajah se ghar ka water pump ruk gaya. pani na hone ki wajah se kapray nahi dhul rahe"},
{bucket:"causal",expected:["kwsc"],text:"sewer burst ki wajah se sarak par pani phail gaya, is liye school jana mushkil hai"},
{bucket:"causal",expected:["kelectric"],text:"paani ni arha qk bijli ni arhi"},
{bucket:"causal",expected:["ssgc"],text:"gas pressure kam hone ki wajah se roti pak nahi rahi"},
{bucket:"causal_independent",expected:["kelectric","sswmb"],text:"light ki supply ni arhi jis ki wajah se motor ruki hai. alag se public dustbin overflow hai"},
{bucket:"causal_independent",expected:["kwsc","sbca"],text:"sewer blockage ke sabab street mein pani jama hai. separately building ke approved plans nahi hain"},
{bucket:"negated",expected:["kelectric"],text:"gas ki supply normal hai magar bijli ka feeder trip ho raha hai"},
{bucket:"negated",expected:["sswmb"],text:"sarak ka koi masla nahi. garbage collection nahi hui"},
{bucket:"negated",expected:["kwsc"],text:"light ka issue nahi hai; water supply ni arhi"},
{bucket:"resolved",expected:["ssgc"],text:"transformer was repaired. gas pressure ab bhi low hai"},
{bucket:"resolved",expected:["kmc"],text:"pani ki supply restored hai magar road toot chuki hai"},
{bucket:"resolved",expected:["sbca"],text:"garbage has been collected. illegal construction has resumed"},
{bucket:"mandatory_review",expected:[],text:"gas leak ki afwah suni hai, khud nahi dekha"},
{bucket:"mandatory_review",expected:[],text:"gas supply band hai, transformer kharab hai aur road toot gayi hai"},
{bucket:"mandatory_review",expected:[],text:"mera mobile kharab hai screen replace karni hai"},
{bucket:"mandatory_review",expected:[],text:"light nahi aa rahi thi ab supply restored hai"}
];
const chainChecks=[
{bucket:"causal",expected:["kelectric"],text:"pani ni arha qk light ni arhi ghar ke kachray ka dher lag gaya pani na hone ki wajah se"},
{bucket:"causal",expected:["kelectric"],text:"paani nahi aa raha kyun ke bijli nahi aa rahi flat mein garbage jama hai pani na hone ki wajah se"},
{bucket:"causal",expected:["kelectric"],text:"water supply absent because electricity supply absent domestic garbage accumulated water supply absent consequently"},
{bucket:"causal",expected:["kelectric"],text:"water supply absent because power supply absent home garbage accumulated water supply absent consequently"},
{bucket:"causal_independent",expected:["kelectric","sswmb"],text:"pani nahi aa raha kyun ke light nahi aa rahi. alag se municipal garbage collection nahi ho rahi"},
{bucket:"dual",expected:["kelectric","kwsc"],text:"light ni arhi aur alag se water supply ni arhi"},
{bucket:"mandatory_review",expected:[],text:"water supply absent because electricity supply absent public garbage not collected water supply absent consequently"},
{bucket:"mandatory_review",expected:[],text:"pani ni arha kuky light ni arhi ghar mein kachra jama hai gas na hone ki wajah se"},
{bucket:"mandatory_review",expected:[],text:"water supply absent because electricity supply absent garbage accumulated water supply absent consequently"},
{bucket:"mandatory_review",expected:[],text:"water supply absent because electricity supply absent domestic garbage accumulated gas supply absent consequently"},
{bucket:"mandatory_review",expected:[],text:"water supply absent because electricity supply absent domestic garbage accumulated water supply absent consequently and road damaged"},
{bucket:"mandatory_review",expected:[],text:"water supply absent because electricity supply absent domestic garbage accumulated water supply absent consequently three independent issues"},
{bucket:"mandatory_review",expected:[],text:"maybe water supply absent because electricity supply absent domestic garbage accumulated water supply absent consequently"},
{bucket:"mandatory_review",expected:[],text:"water supply absent because electricity supply absent domestic garbage accumulated water supply absent consequently; gas regulator broken; road damaged"}
];
for(const [name,fn] of Object.entries(methods).filter(([n])=>["V6 repair + guard","V6 postposed chain + scoped guard","live combined"].includes(n))){const details=chainChecks.map(c=>{const d=fn(c.text),actual=d.review?[]:[...new Set(d.labels)].sort();return {...c,actual,correct:JSON.stringify(actual)===JSON.stringify(c.expected),reason:d.reason}});console.log("CHAIN_CHECK "+JSON.stringify({name,n:details.length,correct:details.filter(x=>x.correct).length,wrong:details.filter(x=>x.actual.length&&!x.correct).length,details}));}
const originalCount=cases.length;
const allCases=[...cases,...fresh,...independent];

for(const [name,fn] of Object.entries(methods)){const records=allCases.map((c,i)=>{const start=performance.now();try{const d=fn(c.text),labels=d.review?[]:[...new Set(d.labels)].sort();return {i,bucket:c.bucket,expected:c.expected,actual:labels,review:d.review,correct:JSON.stringify(labels)===JSON.stringify(c.expected),elapsedMs:performance.now()-start,reason:d.reason}}catch(e){return {i,bucket:c.bucket,expected:c.expected,actual:[],review:true,correct:false,elapsedMs:performance.now()-start,error:String(e)}}});const stats=(rr:typeof records)=>({n:rr.length,correct:rr.filter(x=>x.correct).length,routed:rr.filter(x=>x.actual.length).length,wrong:rr.filter(x=>x.actual.length&&!x.correct).length,errors:rr.filter(x=>"error" in x).length,p95ms:rr.map(x=>x.elapsedMs).sort((a,b)=>a-b)[Math.ceil(rr.length*.95)-1]});const baseline=records.slice(0,originalCount),challenge=records.slice(originalCount,originalCount+fresh.length),verification=records.slice(originalCount+fresh.length);const buckets=Object.fromEntries([...new Set(cases.map(c=>c.bucket))].map(b=>[b,stats(baseline.filter(x=>x.bucket===b))]));const freshBuckets=Object.fromEntries([...new Set(fresh.map(c=>c.bucket))].map(b=>[b,stats(challenge.filter(x=>x.bucket===b))]));results[name]={overall:stats(baseline),buckets,challenge:stats(challenge),verification:stats(verification),freshBuckets,records};console.log("BENCH "+JSON.stringify({name,overall:stats(baseline),buckets,challenge:stats(challenge),verification:stats(verification),freshBuckets}));console.log("REGRESSIONS "+JSON.stringify({name,records:records.filter(x=>x.i<3||/PRIVATE ADDRESS REDACTED/.test(allCases[x.i].text))}));console.log("FAILURE_REASONS "+JSON.stringify({name,reasons:Object.fromEntries([...new Set(records.filter(x=>!x.correct).map(x=>x.reason??"unknown"))].map(r=>[r,records.filter(x=>!x.correct&&(x.reason??"unknown")===r).length]))}));}
console.log("LOAD_ERRORS "+JSON.stringify(errors));
await Deno.writeTextFile("model-audit-results.json",JSON.stringify({cases:allCases,originalCount,results,errors},null,2));
