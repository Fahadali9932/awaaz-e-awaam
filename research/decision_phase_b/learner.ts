/**
 * Lightweight trainable multi-label assertion verifier. Hashing bounds memory;
 * weights are learned from graph units, never from V4's decisions.
 * Per-unit labels: six active departments plus unresolved uncertainty.
 */
import {DEPTS,type Dept,type Unit,type Scenario,sha256,canonicalKey,quarantineFeedback,type FeedbackRecord} from "./contracts.ts";
import {normalizeV4} from "../decision_phase_a/ontology_v4.ts";
const DIM=4096,HEADS=7;
export type Model={schema:1;dimension:number;heads:number;weights:number[][];bias:number[];trainingHash:string;examples:number;epochs:number};
type Feature=[number,number];
function hash(s:string){let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0;}
function features(text:string):Feature[]{
 const original=text.normalize("NFKC").toLowerCase();
 const normal=normalizeV4(text).toLowerCase();
 const m=new Map<number,number>();
 const add=(key:string,w:number)=>{const h=hash(key),i=h%DIM;m.set(i,(m.get(i)??0)+((h&0x80000000)?-w:w));};
 for(const [prefix,source] of [["r:",original],["n:",normal]]){
  const words=source.match(/[\p{L}\p{N}]+/gu)?.filter(w=>!/^\d+$/u.test(w))??[];
  for(const word of words){
   add(prefix+"w:"+word,1.5);
   const t="^"+word+"$";
   for(let n=3;n<=4;n++)for(let j=0;j+n<=t.length;j++)add(prefix+"c:"+t.slice(j,j+n),.35);
  }
  for(let j=1;j<words.length;j++)add(prefix+"b:"+words[j-1]+" "+words[j],1);
 }
 const norm=Math.sqrt([...m.values()].reduce((s,x)=>s+x*x,0))||1;
 return [...m].map(([i,w])=>[i,w/norm]);
}
const sigmoid=(z:number)=>1/(1+Math.exp(-Math.max(-30,Math.min(30,z))));
function vector(u:Unit):number[]{
 const active=new Set(u.issues.filter(x=>x.role==="active").map(x=>x.dept));
 return [...DEPTS.map(d=>Number(active.has(d))),Number(u.issues.some(x=>x.role==="uncertain"))];
}
async function fit(rows:Scenario[],epochs:number,verified:FeedbackRecord[]):Promise<Model>{
 if(!Number.isInteger(epochs)||epochs<1||epochs>20||!rows.length||rows.some(r=>r.partition!=="train"))throw Error("train partition only");
 const trainingHash=await sha256(JSON.stringify(verified.length?{rows,operational:verified}:rows));
 const examples=rows.flatMap(r=>r.units.map(u=>({x:features(u.text),y:vector(u),weight:1})));
 for(const r of verified){const ds=r.departments;examples.push({x:features(r.text),y:[...DEPTS.map(d=>Number(ds!=="defer"&&ds.includes(d))),Number(ds==="defer")],weight:.25});}
 const weights=Array.from({length:HEADS},()=>new Float32Array(DIM)),bias=new Float32Array(HEADS);
 // Deterministic SGD order; no evaluation labels or examples in this routine.
 const indices=examples.map((_,i)=>i);
 let seed=0x439ab;
 const rand=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};
 for(let epoch=0;epoch<epochs;epoch++){
  for(let i=indices.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[indices[i],indices[j]]=[indices[j],indices[i]];}
  const rate=.22/Math.sqrt(1+epoch*.25);
  for(const ix of indices){
   const {x,y,weight}=examples[ix];
   for(let h=0;h<HEADS;h++){
    let z=bias[h];for(const [i,v] of x)z+=weights[h][i]*v;
    const err=(sigmoid(z)-y[h])*(y[h]?2.4:1)*weight;
    bias[h]-=rate*err;
    for(const [i,v] of x)weights[h][i]-=rate*(err*v+.00003*weights[h][i]);
   }
  }
 }
 const round=(x:number)=>Math.round(x*100000)/100000;
 return {schema:1,dimension:DIM,heads:HEADS,weights:weights.map(w=>Array.from(w,round)),bias:Array.from(bias,round),trainingHash,examples:examples.length,epochs};
}
export function train(rows:Scenario[],epochs=8):Promise<Model>{return fit(rows,epochs,[]);}
/** Operational labels are weak evidence, not assertion-level human gold.
 * Authenticate, redact, de-duplicate, exclude evaluation text and cap their
 * influence before retraining. No background learning or production write.
 */
export async function controlledRetrain(rows:Scenario[],records:FeedbackRecord[],trustedKeys:ReadonlyMap<string,CryptoKey>,excludedEvaluationKeys:ReadonlySet<string>,previous:ModelVersion|null,epochs=8){
 if(previous&&!await validateVersion(previous))throw Error("invalid previous version");
 const excluded=new Set([...excludedEvaluationKeys,...rows.map(r=>canonicalKey(r.text)),...rows.flatMap(r=>r.units.map(u=>canonicalKey(u.text)))]);
 const screened=await quarantineFeedback(records,trustedKeys,excluded);
 const limit=Math.floor(rows.length*.05);
 const accepted=screened.accepted.sort((a,b)=>a.eventId.localeCompare(b.eventId)).slice(0,limit);
 const model=await fit(rows,epochs,accepted);
 return {version:await version(model,previous?.id??null),summary:{received:records.length,authenticated:screened.accepted.length,used:accepted.length,quarantined:screened.quarantine.length,excludedByCap:screened.accepted.length-accepted.length,operationalWeight:.25},productionAuthorized:false as const};
}
export type Scores={active:Record<Dept,number>;uncertainty:number};
export function predict(text:string,m:Model):Scores{
 const x=features(text),out:number[]=[];
 for(let h=0;h<HEADS;h++){
  let z=m.bias[h];for(const [i,v] of x)z+=m.weights[h][i]*v;
  out.push(sigmoid(z));
 }
 return {active:Object.fromEntries(DEPTS.map((d,i)=>[d,out[i]])) as Record<Dept,number>,uncertainty:out[6]};
}
export function validModel(x:unknown):x is Model{
 if(!x||typeof x!=="object")return false;
 const m=x as Model;
 return m.schema===1&&m.dimension===DIM&&m.heads===HEADS&&/^[a-f0-9]{64}$/u.test(m.trainingHash)&&Number.isInteger(m.examples)&&m.examples>0&&Number.isInteger(m.epochs)&&m.epochs>=1&&m.epochs<=20&&Array.isArray(m.weights)&&m.weights.length===HEADS&&m.weights.every(w=>Array.isArray(w)&&w.length===DIM&&w.every(v=>Number.isFinite(v)&&Math.abs(v)<1000))&&Array.isArray(m.bias)&&m.bias.length===HEADS&&m.bias.every(v=>Number.isFinite(v)&&Math.abs(v)<1000);
}
export type ModelVersion={id:string;modelHash:string;trainingHash:string;previous:string|null;model:Model};
export async function version(m:Model,previous:string|null):Promise<ModelVersion>{
 if(!validModel(m))throw Error("invalid model");
 const modelHash=await sha256(JSON.stringify(m));
 return {id:modelHash.slice(0,16),modelHash,trainingHash:m.trainingHash,previous,model:m};
}
export async function validateVersion(v:ModelVersion){
 return validModel(v.model)&&v.trainingHash===v.model.trainingHash&&v.modelHash===await sha256(JSON.stringify(v.model))&&v.id===v.modelHash.slice(0,16);
}
export type PromotionEvidence={candidateId:string;datasetHash:string;exact:number;reviewRecall:number;wrongReadyFraction:number;coverage:number;baselineExact:number;syntheticOnly:boolean;independentHumanLabels:boolean};
export async function selectResearchVersion(current:ModelVersion|null,candidate:ModelVersion,e:PromotionEvidence):Promise<{selected:ModelVersion|null;reason:string;productionAuthorized:false}>{
 const out=(selected:ModelVersion|null,reason:string)=>({selected,reason,productionAuthorized:false as const});
 if(!await validateVersion(candidate)||current&&!await validateVersion(current)||candidate.previous!==(current?.id??null)||e.candidateId!==candidate.id||!/^[a-f0-9]{64}$/u.test(e.datasetHash))return out(current,"invalid_version_evidence");
 if([e.exact,e.reviewRecall,e.wrongReadyFraction,e.coverage,e.baselineExact].some(x=>!Number.isFinite(x)||x<0||x>1))return out(current,"invalid_metrics");
 if(e.exact<.95||e.reviewRecall<.99||e.wrongReadyFraction>.01||e.exact<e.baselineExact||e.coverage<.5)return out(current,"quality_gate_failed_rollback");
 return out(candidate,"research_checkpoint_only");
}
