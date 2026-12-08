/** Research-only scoped classifier. Separate discourse roles from domain ranking. */
import {canonicalize} from "./concepts.ts";
import {classifyPrototype,type Model} from "./prototypes.ts";
import {analyzeAssertions} from "./assertions.ts";
import {classifyV11,type DepartmentId,type V11ModelArtifact} from "../../supabase/functions/_shared/v11-engine.ts";
export type Result={state:"ready"|"review"|"invalid";departments:DepartmentId[];reason:string;confidence:"uncertain"|"corroborated"|"rule_only"};
const assets:Record<DepartmentId,RegExp>={
 kelectric:/\b(?:bijli|light|electric|electricity|power|transformer|voltage|feeder|phase|pole|khamb\w*|wire|taar|cable|load\s*shedding)\b/i,
 kmc:/\b(?:road|sarak|footpath|pavement|pothole\w*|gaddh\w*|khadd\w*|street\s+light|street\s+lamp|traffic\s+signal|bridge|pul|park|flyover|drain|nala|naala|asphalt|railing|sidewalk)\b/i,
 kwsc:/\b(?:pani|water|sewer|sewage|gutter|manhole|tap|nal|pipeline|water\s+valve|water\s+main|tanki|dhakkan)\b/i,
 ssgc:/\b(?:gas|chulh\w*|flame|ssgc|regulator)\b/i,
 sswmb:/\b(?:kachra|garbage|waste|trash|kura|safai|cleaning|sweeper|bin|dumpster|dead\s+animal|janwar|raddi|refuse|furniture|collection)\b/i,
 sbca:/\b(?:building|imarat|construction|tameer|builder|floor|manzil|pillar|wall|deewar|balcony|foundation|excavation|chh?ajja|plot|plans)\b/i,
};
const defect=/\b(?:band|nahi|na|missing|broken|toot\w*|damage\w*|khara[bp]|fault|faulty|illegal|unsafe|overflow\w*|leak\w*|burst|phat\w*|choke\w*|crack\w*|dara+r\w*|kam|low|zero|ghalat|wrong|jama|pile|dher|badboo|black|dirty|contaminat\w*|pothole\w*|gaddh\w*|khadd\w*|dhans\w*|latak\w*|jal\w*|jhuk\w*|trip\w*|down|burn\w*|collapse|gir\w*|cut|kaat\w*|utar\w*|ukhar\w*|jam|backflow|fluctuat\w*|smoke|khatra|unauthorized|obstruct\w*|blocked|stolen|chori|ghaib|ghayab|gayab|kamzor|pressure|repair|marammat|approval|permit)\b/i;
const separator=/\b(?:aur\s+alag\s+masla\s+yeh?\s+hai|aur\s+alag\s+se|alag\s+se|is\s*ke\s+ilawa|ek\s+aur\s+alag\s+problem|aik\s+aur\s+alag\s+problem|doosr[ai]\s+(?:taraf|masla)|dus[r]?i\s+taraf|a\s+separate\s+issue\s+is|another\s+(?:issue|problem)(?:\s+is)?|independently|separately|in\s+addition|plus)\b/gi;
const deny=/\b(?:ye\s+baat\s+ghalat\s+hai\s+ke|ab\s+ye\s+masla\s+nahi\s+hai\s+ke|it\s+is\s+not\s+true\s+that|there\s+is\s+no\s+current\s+issue\s+that)\b/i;
const prior=/\b(?:pehle\s+ye\s+masla\s+tha\s+ke|purani\s+complaint\s+thi\s+ke|earlier\s+issue\s+was\s+that|previously\s+we\s+reported\s+that)\b/i;
const fixed=/\b(?:magar\s+woh\s+ab\s+theek\s+ho\s+chuka\s+hai|but\s+that\s+issue\s+has\s+now\s+been\s+fixed|ab\s+theek\s+ho\s+(?:gaya|chuka|chuki)\s+hai)\b/i;
const causal=/\b(?:is\s+wajah\s+se|is\s+se|jis\s+ki\s+wajah\s+se|as\s+a\s+result|us\s+ki\s+wajah\s+se)\b/i;
const unknown=/\b(?:pata\s+nahi\s+(?:kya|kis\s+ka|kis\s+cheez)|no\s+idea\s+what|cannot\s+tell\s+what|cannot\s+describe|ya\s+nahi|shayad|maybe|not\s+sure\s+(?:what|whether)|baad\s+mein\s+bata\w*)\b/i;
const privateDispute=/\b(?:landlord|kiray[ae]dar|tenant|private\s+(?:jhagra|dispute)|personal\s+(?:jhagra|dispute)|wifi|wi-fi|internet\s+provider)\b/i;
const order=(xs:Iterable<DepartmentId>)=>[...new Set(xs)].sort();
function owners(t:string):DepartmentId[]{
 let s=t.replace(/\bstreet\s+(?:light|lamp)\b/gi," streetlamp ");
 const found:DepartmentId[]=[];
 for(const [d,p] of Object.entries(assets) as [DepartmentId,RegExp][]){
  let local=d==="kelectric"?s:t;
  if(d==="kwsc")local=local.replace(/\bgas\s+(?:ki\s+|ka\s+)?(?:distribution\s+)?(?:pipeline|pipe|valve)\b/gi," gas ");
  if(d==="kmc")local=local.replace(/\b(?:road|sarak|bridge|pul|footpath)\s+(?:ke\s+(?:paas|qareeb)|par|mein|pe)\s+(?=(?:pani|water|gas|kachra|garbage|bijli|wire|transformer|sewer|gutter|manhole)\b)/gi," ");
  if(p.test(local))found.push(d);
 }
 return order(found);
}
export type Thresholds={score:number;margin:number};
export function decideV3(input:string,artifact:V11ModelArtifact,model:Model,thresholds:Thresholds):Result {
 const review=(reason:string):Result=>({state:"review",departments:[],reason,confidence:"uncertain"});
 if(typeof input!=="string"||!input.trim()||input.length>8192||input.trim().split(/\s+/u).length>200||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u.test(input))return {state:"invalid",departments:[],reason:"INPUT_LIMIT",confidence:"uncertain"};
 const text=canonicalize(input);
 if(privateDispute.test(text)||unknown.test(text))return review("UNRESOLVED_CONTEXT");
 const explicit=text.split(separator);
 if(explicit.length>3||explicit.some(x=>!x.trim()))return review("INCOMPLETE_OR_OVER_CAP");
 const active=new Set<DepartmentId>();let corroborated=true;
 for(const group of explicit){
  let found=false;let roleUnknown=false;
  for(let sentence of group.split(/[.!?;۔\n]+/u)){
   sentence=sentence.trim();if(!sentence)continue;
   if(deny.test(sentence))continue;
   if(prior.test(sentence)){if(fixed.test(sentence))continue;roleUnknown=true;continue;}
   if(fixed.test(sentence))continue;
   const cm=causal.exec(sentence);
   if(cm&&cm.index>0)sentence=sentence.slice(0,cm.index);
   if(!defect.test(sentence))continue;
   const a=analyzeAssertions(sentence);
   if(a.uncertain){roleUnknown=true;continue;}
   const os=owners(sentence);
   const positives=a.active.filter(d=>os.includes(d));
   const excluded=new Set(a.assertions.filter(x=>x.status==="negated"||x.status==="resolved"||x.status==="consequence").map(x=>x.department));
   const possible=os.filter(d=>!excluded.has(d));
   if(!possible.length&&!positives.length)continue;
   const p=classifyPrototype(sentence,model);
   const ranked=p.filter(x=>possible.includes(x.dept));
   const best=ranked[0],second=ranked[1];
   let v11:DepartmentId[]=[];
   try{v11=classifyV11(sentence,artifact).departments;}catch{return review("CLASSIFIER_FAILURE");}
   // Positive assertions with separate domain evidence take priority.
   // For single-domain clauses, require an actual asset and a local defect.
   let selected:DepartmentId[]=[];
   if(positives.length>1)selected=positives;
   else if(possible.length===1)selected=possible;
   else if(positives.length===1&&v11.includes(positives[0]))selected=positives;
   else if(best&&best.score>=thresholds.score&&best.score-(second?.score??0)>=thresholds.margin&&v11.includes(best.dept))selected=[best.dept];
   else if(positives.length===1&&possible.every(d=>d===positives[0]||a.assertions.some(x=>x.department===d&&x.status==="context")))selected=positives;
   else {roleUnknown=true;continue;}
   if(!selected.length)continue;
   found=true;
   for(const d of selected){active.add(d);if(!v11.includes(d)||!p.some(x=>x.dept===d&&x.score>=thresholds.score))corroborated=false;}
  }
  if(roleUnknown)return review("AMBIGUOUS_DISCOURSE");
  if(explicit.length>1&&!found)return review("UNRESOLVED_INDEPENDENT_UNIT");
 }
 const ds=order(active);
 if(ds.length>2)return review("DEPARTMENT_CAP");
 if(!ds.length)return review("NO_ACTIVE_ISSUE");
 return {state:"ready",departments:ds,reason:"SCOPED_CLASSIFICATION",confidence:corroborated?"corroborated":"rule_only"};
}

/** Fail-closed selective policy. Validation evidence is supplied explicitly;
 * there is no automatically trusted confidence value or default approval.
 * A review decision retains no authorized departments.
 */
export type ReliabilityGate={sampleCount:number;correctCount:number;lower95:number;eligible:boolean};
export function fitReliability(sampleCount:number,correctCount:number):ReliabilityGate{
 if(!Number.isSafeInteger(sampleCount)||!Number.isSafeInteger(correctCount)||sampleCount<=0||correctCount<0||correctCount>sampleCount)
  return {sampleCount:0,correctCount:0,lower95:0,eligible:false};
 const p=correctCount/sampleCount,z=1.959963984540054;
 const lower95=(p+z*z/(2*sampleCount)-z*Math.sqrt((p*(1-p)+z*z/(4*sampleCount))/sampleCount))/(1+z*z/sampleCount);
 return {sampleCount,correctCount,lower95,eligible:sampleCount>=50&&lower95>=.95};
}
export function applySelectiveGate(result:Result,gate:ReliabilityGate):Result{
 if(result.state!=="ready")return result;
 const verified=fitReliability(gate.sampleCount,gate.correctCount);
 if(result.confidence!=="corroborated"||!verified.eligible||result.departments.length<1||result.departments.length>2)
  return {state:"review",departments:[],reason:"UNVERIFIED_ROUTE_CONFIDENCE",confidence:"uncertain"};
 return result;
}
