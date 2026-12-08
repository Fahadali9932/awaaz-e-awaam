/**
 * Offline, private evaluation protocol for independent reviewer labels.
 * Run locally with only --allow-read to the three supplied datasets and
 * manifest. Never upload private complaint text or identities to GitHub.
 * Attestation is external: machine checks do not prove independent authorship.
 */
import {decideV4} from "./decision_v4.ts";
import {train,type Catalog} from "./prototypes.ts";
import {fitReliability,applySelectiveGate} from "./decision_v3.ts";
import {assessComplaintDraft,type DepartmentId,type V11ModelArtifact} from "../../supabase/functions/_shared/v11-engine.ts";
import model from "../../supabase/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
const artifact=model as unknown as V11ModelArtifact;
const departments=new Set(["kelectric","kmc","kwsc","sbca","ssgc","sswmb"]);
const buckets=new Set(["single","dual","causal","causal_independent","negated","resolved","context","mandatory_review"]);
type Label=DepartmentId[]|"defer";
type Row={id:string;family:string;language:string;bucket:string;text:string;first:Label;second:Label;adjudicated?:Label};
type Manifest={schema:1;candidateCommit:string;catalogSha256:string;calibrationSha256:string;holdoutSha256:string;sourceDescription:string;reviewers:[string,string];adjudicator:string;independentAttested:boolean;redactionAttested:boolean;frozenBeforeScoring:boolean};
const same=(a:Label,b:Label)=>JSON.stringify(a==="defer"?a:[...a].sort())===JSON.stringify(b==="defer"?b:[...b].sort());
const validLabel=(v:unknown):v is Label=>v==="defer"||Array.isArray(v)&&v.length>=1&&v.length<=2&&new Set(v).size===v.length&&v.every(x=>typeof x==="string"&&departments.has(x));
const opaque=(x:unknown)=>typeof x==="string"&&/^[A-Za-z0-9_-]{3,80}$/u.test(x);
function require(x:unknown,reason:string):asserts x{if(!x)throw Error(reason);}
const hash=async(bytes:Uint8Array)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes.slice().buffer as ArrayBuffer))).map(x=>x.toString(16).padStart(2,"0")).join("");
const normalize=(t:string)=>t.normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}]+/gu," ").trim();
export function parseRows(raw:string,partition:string):Row[]{
 const seen=new Set<string>(),texts=new Set<string>();
 return raw.trim().split("\n").map((line,i)=>{
  let r:Row;try{r=JSON.parse(line);}catch{throw Error(partition+" row "+i+" invalid JSON");}
  require(r&&opaque(r.id)&&opaque(r.family),partition+" row "+i+" invalid opaque identifiers");
  require(!seen.has(r.id),partition+" duplicate id");seen.add(r.id);
  require(typeof r.language==="string"&&["roman_urdu","urdu","english","mixed"].includes(r.language),partition+" invalid language");
  require(buckets.has(r.bucket),partition+" invalid bucket");
  require(typeof r.text==="string"&&r.text.trim()&&r.text.length<=8192&&r.text.trim().split(/\s+/u).length<=200,partition+" invalid complaint length");
  // This is only a basic tripwire, not an automated PII redactor.
  require(!/\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b|\b(?:\+?92[-\s]?)?0?3\d{2}[-\s]?\d{7}\b|\b\d{5}-\d{7}-\d\b/u.test(r.text),partition+" possible identifier; redact before evaluation");
  require(validLabel(r.first)&&validLabel(r.second),partition+" invalid reviewer label");
  if(!same(r.first,r.second))require(validLabel(r.adjudicated),partition+" disagreement requires adjudication");
  else if(r.adjudicated!==undefined)require(validLabel(r.adjudicated)&&same(r.first,r.adjudicated),partition+" inconsistent adjudication");
  const key=normalize(r.text);require(key&&!texts.has(key),partition+" duplicate normalized complaint");texts.add(key);
  return r;
 });
}
const expected=(r:Row):Label=>r.adjudicated??r.first;
const matches=(e:Label,state:string,ds:DepartmentId[])=>e==="defer"?state==="ask"||state==="review":state==="ready"&&same(e,ds);
type Outcome={state:string;departments:DepartmentId[];correct:boolean;ms:number};
function metrics(rows:{label:Label;outcome:Outcome}[]){
 const n=rows.length,ready=rows.filter(x=>x.outcome.state==="ready"),must=rows.filter(x=>x.label==="defer");
 const correct=rows.filter(x=>x.outcome.correct).length,wrongReady=ready.filter(x=>!x.outcome.correct).length,correctDefer=must.filter(x=>x.outcome.correct).length;
 const ms=rows.map(x=>x.outcome.ms).sort((a,b)=>a-b);
 return {n,correct,exact:n?correct/n:null,ready:ready.length,coverage:n?ready.length/n:null,wrongReady,wrongReadyFraction:ready.length?wrongReady/ready.length:null,requiredDefer:must.length,correctDefer,reviewRecall:must.length?correctDefer/must.length:null,p50Ms:ms[Math.floor(ms.length*.5)]??null,p95Ms:ms[Math.floor(ms.length*.95)]??null};
}
if(import.meta.main){
 try{
 require(Deno.args.length===4,"usage: catalog.json calibration.jsonl holdout.jsonl manifest.json");
 const [catalogBytes,calBytes,testBytes,manifestBytes]=await Promise.all(Deno.args.map(x=>Deno.readFile(x)));
 const decode=(x:Uint8Array)=>new TextDecoder().decode(x);
 let manifest:Manifest;try{manifest=JSON.parse(decode(manifestBytes)) as Manifest;}catch{throw Error("invalid manifest JSON");}
 require(manifest.schema===1&&/^[0-9a-f]{40}$/u.test(manifest.candidateCommit),"invalid manifest candidate");
 require(manifest.independentAttested===true&&manifest.redactionAttested===true&&manifest.frozenBeforeScoring===true,"reviewer attestations required");
 require(typeof manifest.sourceDescription==="string"&&manifest.sourceDescription.trim().length>=20,"source description missing");
 require(Array.isArray(manifest.reviewers)&&manifest.reviewers.length===2&&manifest.reviewers.every(opaque)&&opaque(manifest.adjudicator)&&new Set([...manifest.reviewers,manifest.adjudicator]).size===3,"three distinct pseudonymous reviewer identifiers required");
 require(await hash(catalogBytes)===manifest.catalogSha256&&await hash(calBytes)===manifest.calibrationSha256&&await hash(testBytes)===manifest.holdoutSha256,"frozen dataset hash mismatch");
 const cal=parseRows(decode(calBytes),"calibration"),test=parseRows(decode(testBytes),"holdout");
 const families=new Set(cal.map(r=>r.family)),keys=new Set(cal.map(r=>normalize(r.text))),ids=new Set(cal.map(r=>r.id));
 require(test.every(r=>!families.has(r.family)&&!keys.has(normalize(r.text))&&!ids.has(r.id)),"partition leakage");
 let catalog:Catalog;try{catalog=JSON.parse(decode(catalogBytes)) as Catalog;}catch{throw Error("invalid catalog JSON");}
 const learned=train(catalog);
 const threshold={score:.12,margin:.02}; // frozen V4 threshold; no tuning on holdout
 const calibration=cal.map(r=>({label:expected(r),decision:decideV4(r.text,artifact,learned,threshold)}));
 const corroborated=calibration.filter(r=>r.decision.state==="ready"&&r.decision.confidence==="corroborated");
 const reliability=fitReliability(corroborated.length,corroborated.filter(r=>matches(r.label,r.decision.state,r.decision.departments)).length);
 const rows=test.map(r=>{
  const label=expected(r),start=performance.now(),b=assessComplaintDraft(r.text,artifact),bms=performance.now()-start;
  const t=performance.now(),d=decideV4(r.text,artifact,learned,threshold),dms=performance.now()-t;
  const g=applySelectiveGate(d,reliability);
  const outcome=(state:string,departments:DepartmentId[],ms:number):Outcome=>({state,departments,correct:matches(label,state,departments),ms});
  return {label,bucket:r.bucket,language:r.language,baseline:outcome(b.state,b.state==="ready"?b.departments:[],bms),candidate:outcome(d.state,d.departments,dms),selective:outcome(g.state,g.departments,dms)};
 });
 const summary=(xs:typeof rows)=>Object.fromEntries((["baseline","candidate","selective"] as const).map(k=>[k,metrics(xs.map(x=>({label:x.label,outcome:x[k]})))]));
 const results=summary(rows),candidate=results.candidate,baseline=results.baseline;
 const gate={minimumHoldout:test.length>=600,minimumCalibration:cal.length>=300,minimumMandatoryReview:candidate.requiredDefer>=100,exact95:(candidate.exact??0)>=.95,review99:(candidate.reviewRecall??0)>=.99,wrongReady1:(candidate.wrongReadyFraction??1)<=.01,nonRegression:candidate.correct>=baseline.correct};
 // No raw texts, row IDs, reviewer IDs or source description are emitted.
 console.log(JSON.stringify({schema:1,candidateCommit:manifest.candidateCommit,calibrationSha256:manifest.calibrationSha256,holdoutSha256:manifest.holdoutSha256,provenance:"externally attested; not independently verified by this script",calibrationCount:cal.length,reliability,results,byBucket:Object.fromEntries([...buckets].map(k=>[k,summary(rows.filter(r=>r.bucket===k))])),byLanguage:Object.fromEntries(["roman_urdu","urdu","english","mixed"].map(k=>[k,summary(rows.filter(r=>r.language===k))])),gate,allNumericGatesMet:Object.values(gate).every(Boolean),releaseAuthorized:false},null,2));
 if(!Object.values(gate).every(Boolean))Deno.exit(2);
 }catch(e){console.error("Evaluation rejected: "+(e instanceof Error?e.message:"invalid input"));Deno.exit(1);}
}
