/**
 * PRIVATE OFFLINE validation of the frozen V5 graph candidate. No network,
 * training, threshold selection, production writes, or raw-text reporting.
 * Use the Phase A independently adjudicated, redacted JSONL format.
 */
import {parseRows} from "../decision_phase_a/independent_eval.ts";
import {decideGraph} from "./graph_engine.ts";
import {decideV4} from "../decision_phase_a/decision_v4.ts";
import {train,type Catalog} from "../decision_phase_a/prototypes.ts";
import {assessComplaintDraft,type V11ModelArtifact} from "../../supabase/functions/_shared/v11-engine.ts";
import model from "../../supabase/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
import {same,type Dept} from "../decision_phase_b/contracts.ts";
const artifact=model as unknown as V11ModelArtifact;
type Label=Dept[]|"defer";
type Result={state:string;departments:Dept[];ms:number};
const require=(x:unknown,reason:string)=>{if(!x)throw Error(reason)};
const hash=async(b:Uint8Array)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b.slice().buffer as ArrayBuffer))).map(x=>x.toString(16).padStart(2,"0")).join("");
const normalize=(t:string)=>t.normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}]+/gu," ").trim();
const opaque=(x:unknown)=>typeof x==="string"&&/^[A-Za-z0-9_-]{3,80}$/u.test(x);
const outcome=<T extends {state:string;departments:Dept[]}>(f:()=>T):Result=>{const t=performance.now(),d=f();return {state:d.state,departments:d.departments,ms:performance.now()-t};};
function metric(rows:{label:Label;decision:Result}[]){
 const n=rows.length,ready=rows.filter(r=>r.decision.state==="ready"),must=rows.filter(r=>r.label==="defer");
 const hit=(r:typeof rows[number])=>r.label==="defer"?["review","ask"].includes(r.decision.state):r.decision.state==="ready"&&same(r.label,r.decision.departments);
 const good=ready.filter(hit).length,reviewed=must.filter(hit).length,correct=rows.filter(hit).length,ms=rows.map(r=>r.decision.ms).sort((a,b)=>a-b);
 return {n,correct,exact:n?correct/n:null,ready:ready.length,wrongReady:ready.length-good,precision:ready.length?good/ready.length:null,coverage:n?ready.length/n:null,mandatoryReview:must.length,correctReview:reviewed,reviewRecall:must.length?reviewed/must.length:null,p50Ms:ms[Math.floor(ms.length*.5)]??null,p95Ms:ms[Math.floor(ms.length*.95)]??null};
}
if(import.meta.main){
 try{
  require(Deno.args.length===4,"usage: catalog.json calibration.jsonl holdout.jsonl manifest.json");
  const [cb,ab,tb,mb]=await Promise.all(Deno.args.map(p=>Deno.readFile(p))),decode=(x:Uint8Array)=>new TextDecoder().decode(x);
  const m=JSON.parse(decode(mb));
  require(m.schema===1&&typeof m.candidateCommit==="string"&&/^[0-9a-f]{40}$/u.test(m.candidateCommit),"invalid candidate manifest");
  require(m.independentAttested===true&&m.redactionAttested===true&&m.frozenBeforeScoring===true,"external reviewer attestations required");
  require(typeof m.sourceDescription==="string"&&m.sourceDescription.trim().length>=20,"source description required");
  require(Array.isArray(m.reviewers)&&m.reviewers.length===2&&m.reviewers.every(opaque)&&opaque(m.adjudicator)&&new Set([...m.reviewers,m.adjudicator]).size===3,"three distinct pseudonymous reviewers required");
  require(await hash(cb)===m.catalogSha256&&await hash(ab)===m.calibrationSha256&&await hash(tb)===m.holdoutSha256,"frozen dataset hash mismatch");
  const cal=parseRows(decode(ab),"calibration"),test=parseRows(decode(tb),"holdout");
  const ids=new Set(cal.map(r=>r.id)),keys=new Set(cal.map(r=>normalize(r.text))),families=new Set(cal.map(r=>r.family));
  require(test.every(r=>!ids.has(r.id)&&!keys.has(normalize(r.text))&&!families.has(r.family)),"partition leakage");
  const proto=train(JSON.parse(decode(cb)) as Catalog);
  const rows=test.map(r=>{const label=r.adjudicated??r.first;
   const v11=outcome(()=>{const d=assessComplaintDraft(r.text,artifact);return {state:d.state,departments:d.state==="ready"?d.departments:[]};});
   const v4=outcome(()=>decideV4(r.text,artifact,proto,{score:.12,margin:.02}));
   const v5=outcome(()=>decideGraph(r.text));
   require(v5.departments.length<=2&&(v5.state==="ready"||v5.departments.length===0),"route invariant");
   return {label,bucket:r.bucket,language:r.language,v11,v4,v5};
  });
  const summary=(xs:typeof rows)=>Object.fromEntries((["v11","v4","v5"] as const).map(k=>[k,metric(xs.map(r=>({label:r.label,decision:r[k]})))]));
  const results=summary(rows),c=results.v5;
  const gates={minimumHoldout:test.length>=600,minimumCalibration:cal.length>=300,minimumReview:c.mandatoryReview>=100,exact95:(c.exact??0)>=.95,precision99:(c.precision??0)>=.99,review99:(c.reviewRecall??0)>=.99,coverage50:(c.coverage??0)>=.5,nonRegression:c.correct>=Math.max(results.v11.correct,results.v4.correct),p50:(c.p50Ms??Infinity)<5,p95:(c.p95Ms??Infinity)<15};
  console.log(JSON.stringify({schema:1,candidateCommit:m.candidateCommit,holdoutSha256:m.holdoutSha256,calibrationSha256:m.calibrationSha256,provenance:"externally attested; verify exact checked-out commit and authorship separately",results,byLanguage:Object.fromEntries([...new Set(rows.map(r=>r.language))].map(k=>[k,summary(rows.filter(r=>r.language===k))])),byBucket:Object.fromEntries([...new Set(rows.map(r=>r.bucket))].map(k=>[k,summary(rows.filter(r=>r.bucket===k))])),gates,allNumericGatesMet:Object.values(gates).every(Boolean),productionAuthorized:false},null,2));
  if(!Object.values(gates).every(Boolean))Deno.exit(2);
 }catch{console.error("Private evaluation rejected: invalid manifest, privacy tripwire, data integrity, label, or inference invariant.");Deno.exit(1);}
}
