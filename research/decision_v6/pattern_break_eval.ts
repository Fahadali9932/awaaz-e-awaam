/** Score frozen candidate only. No fitting, no production calls. */
import {createHash} from "node:crypto";
import {generate,departments,type Row,type Dept} from "./pattern_break_generator.ts";
import {decideV6} from "./graph_engine.ts";
import {decideGraph} from "../decision_v5/graph_engine.ts";
import {normalizeV6} from "./concepts.ts";
import {parseScopes} from "./graph_engine.ts";
type Metrics={n:number;correct:number;ready:number;correctReady:number;wrongReady:number;review:number;correctReview:number;valid:number;falseDefer:number;invalid:number};
const empty=():Metrics=>({n:0,correct:0,ready:0,correctReady:0,wrongReady:0,review:0,correctReview:0,valid:0,falseDefer:0,invalid:0});
const stats=new Map<string,Metrics>(),times:number[]=[];
const digest=createHash("sha256"),signatures=new Set<string>(),seen=new Set<string>(),semanticFamilies=new Set<string>();
const pairCounts:Record<string,number>={},reasonCounts:Record<string,number>={};
const expectedDept:Record<string,number>={},predictedDept:Record<string,number>={},correctDept:Record<string,number>={};
const errorExamples:Record<string,unknown>={};
const same=(a:Dept[]|"defer",b:Dept[]|"defer")=>JSON.stringify(a==="defer"?a:[...a].sort())===JSON.stringify(b==="defer"?b:[...b].sort());
function update(key:string,row:Row,actual:Dept[]|"defer",state:string){
 const m=stats.get(key)??empty();stats.set(key,m);
 m.n++;const ok=same(row.expected,actual)&&state!=="invalid";
 m.correct+=Number(ok);if(state==="invalid")m.invalid++;
 if(actual!=="defer"){m.ready++;m.correctReady+=Number(ok);m.wrongReady+=Number(!ok);}
 if(row.expected==="defer"){m.review++;m.correctReview+=Number(ok);}
 else{m.valid++;m.falseDefer+=Number(actual==="defer");}
}
const summarize=(m:Metrics)=>({...m,exact:m.correct/m.n,precision:m.ready?m.correctReady/m.ready:null,reviewRecall:m.review?m.correctReview/m.review:null,coverage:m.ready/m.n,validRouteRecall:m.valid?m.correctReady/m.valid:null});
const [out]=Deno.args;if(!out)throw Error("output directory required");
await Deno.mkdir(out,{recursive:true});
let total=0,wordTotal=0,minWords=Infinity,maxWords=0,atLeast50=0,atLeast80=0,peak=Deno.memoryUsage().rss;
for(const row of generate(10000)){
 const key=row.text.normalize("NFKC").toLowerCase().replace(/[\p{P}\p{S}\s]+/gu," ").trim();
 if(seen.has(key)||signatures.has(row.signature))throw Error("duplicate row or composition signature");
 seen.add(key);signatures.add(row.signature);
 for(const f of row.families)semanticFamilies.add(f);
 digest.update(JSON.stringify(row)+"\n");
 const t=performance.now(),d=decideV6(row.text),ms=performance.now()-t;
 times.push(ms);
 if(d.departments.length>2||d.state!=="ready"&&d.departments.length)throw Error("routing cap invariant");
 const actual=d.state==="ready"?d.departments:"defer";
 const ok=same(row.expected,actual)&&d.state!=="invalid";
 for(const k of ["all","primary/"+row.primary,"primarySize/"+row.primary+"/"+(row.flags.long?"long":"short"),"bucket/"+row.bucket,"primaryBucket/"+row.primary+"/"+row.bucket,"language/"+row.language,"size/"+(row.flags.long?"long":"short"),"length/"+(row.words<25?"under25":row.words<60?"25-59":row.words<120?"60-119":"120-200"),"pattern/"+row.pattern,"identity/"+row.flags.identity,"abuse/"+row.flags.abuse,"government/"+row.flags.government,"allNoise/"+(row.flags.identity&&row.flags.abuse&&row.flags.government)])update(k,row,actual,d.state);
 const baseline=decideGraph(row.text),baselineActual=baseline.state==="ready"?baseline.departments:"defer";
 for(const k of ["all","primary/"+row.primary,"bucket/"+row.bucket,"size/"+(row.flags.long?"long":"short")])update("v5/"+k,row,baselineActual,baseline.state);
 if(row.expected!=="defer"){
  for(const x of row.expected){expectedDept[x]=(expectedDept[x]??0)+1;if(actual!=="defer"&&actual.includes(x))correctDept[x]=(correctDept[x]??0)+1;}
  if(row.expected.length===2){const pair=[...row.expected].sort().join("+");pairCounts[pair]=(pairCounts[pair]??0)+1;}
 }
 if(actual!=="defer")for(const x of actual)predictedDept[x]=(predictedDept[x]??0)+1;
 if(!ok){
  const k=row.primary+"/"+row.bucket+"/"+d.reason;reasonCounts[k]=(reasonCounts[k]??0)+1;
  if(!errorExamples[k]&&Object.keys(errorExamples).length<90)errorExamples[k]={id:row.id,primary:row.primary,bucket:row.bucket,language:row.language,expected:row.expected,actual,reason:d.reason,words:row.words,families:row.families,normal:normalizeV6(row.text),scopes:parseScopes(row.text).scopes};
 }
 total++;wordTotal+=row.words;minWords=Math.min(minWords,row.words);maxWords=Math.max(maxWords,row.words);atLeast50+=Number(row.words>=50);atLeast80+=Number(row.words>=80);
 if(total%10000===0){peak=Math.max(peak,Deno.memoryUsage().rss);console.log("STRESS_PROGRESS "+JSON.stringify({total,primary:row.primary,metrics:summarize(stats.get("primary/"+row.primary)!)}));}
}
if(total!==60000||departments.some(d=>stats.get("primary/"+d)?.n!==10000))throw Error("dataset quota");
if(departments.some(d=>stats.get("primary/"+d)?.n!==10000)||stats.get("size/long")?.n!==30000||stats.get("size/short")?.n!==30000)throw Error("length quota");
if(Object.keys(pairCounts).length!==15)throw Error("not all department pairs represented");
times.sort((a,b)=>a-b);const all=summarize(stats.get("all")!);
const report={scope:"First scoring of frozen V6 on new 60k same-author synthetic pattern-breaking cases; excludes previous 60k exact normalized texts; 72 incident families, shared compositional grammar; not independent human gold",candidateCheckpoint:Deno.env.get("GITHUB_SHA")??"local",generatorCommit:"3f78cf17a080e791c3553a2a848370f1c3a1977f",hash:digest.digest("hex"),total,uniqueNormalizedTexts:seen.size,uniqueIssueCoreSignatures:signatures.size,declaredBaseIncidentFamilies:72,sharedFamilyTemplates:true,observedFamilyIdStrings:semanticFamilies.size,wordStats:{min:minWords,max:maxWords,mean:wordTotal/total,atLeast50,atLeast80},pairs:pairCounts,departmentRecall:Object.fromEntries(departments.map(d=>[d,{expected:expectedDept[d]??0,recovered:correctDept[d]??0,predicted:predictedDept[d]??0,recall:(correctDept[d]??0)/(expectedDept[d]??1)}])),all,groups:Object.fromEntries([...stats].map(([k,v])=>[k,summarize(v)])),latency:{medianMs:times[Math.floor(total*.5)],p95Ms:times[Math.floor(total*.95)],maxMs:times.at(-1),sampledProcessRssBytes:peak,scope:"includes dataset generation in process RSS, excludes it from inference timing; not hosted-edge latency"},errors:reasonCounts,errorExamples,gates:{exact95:all.exact>=.95,precision99:(all.precision??0)>=.99,review99:(all.reviewRecall??0)>=.99,coverage50:all.coverage>=.5},productionAuthorized:false};
await Deno.writeTextFile(out+"/report.json",JSON.stringify(report,null,2));
console.log("STRESS_REPORT "+JSON.stringify(report));
