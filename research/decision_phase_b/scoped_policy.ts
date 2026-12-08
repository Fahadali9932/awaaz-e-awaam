/**
 * Phase B second policy: explicit discourse roles before classification.
 * A trained signal can flag disagreement; it cannot invent a route. The
 * previous strict agreement policy remains available for comparison.
 */
import {decideV4} from "../decision_phase_a/decision_v4.ts";
import {normalizeV4,ontologyEvidence} from "../decision_phase_a/ontology_v4.ts";
import {classifyV11,type V11ModelArtifact} from "../../supabase/functions/_shared/v11-engine.ts";
import {classifyPrototype,type Model as Prototype} from "../decision_phase_a/prototypes.ts";
import {predict,type Model} from "./learner.ts";
import {DEPTS,type Dept,same} from "./contracts.ts";
import {type Decision,type Thresholds} from "./policy.ts";
const boundary=/\b(?:aur\s+alag\s+(?:masla\s+yeh?\s+(?:hai|hy|h)|se)|alag\s+se|is\s*ke\s+ilawa|(?:ek|aik)\s+aur\s+(?:alag\s+)?(?:masla|problem)|doo?s(?:r[aiy]|re)\s+(?:taraf|masla|issue|jagah|block)|a\s+separate\s+(?:issue|problem)\s+is|another\s+(?:issue|problem)(?:\s+is)?|independently|separately|in\s+addition|plus)\b|(?:اور\s+الگ\s+مسئلہ\s+یہ\s+ہے|اس\s+کے\s+علاوہ|دوسر[یا]\s+(?:مسئلہ|جگہ|طرف)|ایک\s+اور\s+مسئلہ|الگ\s+سے)/giu;
const causal=/\b(?:is\s+wajah\s+se|is\s+sabab\s+se|is\s+se|jis\s+ki\s+wajah\s+se|us\s+ki\s+wajah\s+se|natij[ae]\s+mein|as\s+a\s+result|consequently|therefore)\b|(?:نتیجے\s+میں|اس\s+وجہ\s+سے|اس\s+کے\s+باعث)/iu;
const uncertain=/\b(?:shayad|maybe|perhaps|pata\s+nahi\s+(?:ab|kya|kis\s+ka|kis\s+cheez)|maloom\s+nahi|yaqeen\s+nahi|confirm\s+nahi|cannot\s+confirm|cannot\s+(?:tell|describe)|not\s+sure\s+(?:what|whether)|do\s+not\s+know\s+whether|no\s+idea\s+what|ya\s+(?:nahi|sirf\s+afwah)|only\s+a\s+rumou?r|baad\s+mein\s+bata\w*)\b|(?:شاید|پت[اہ]\s+نہیں|یقین\s+نہیں|صرف\s+افواہ)/iu;
const denial=/\b(?:yeh?\s+baat\s+ghalat\s+hai\s+ke|is\s+shikayat\s+ki\s+tasdeeq\s+nahi|main\s+yeh?\s+nahi\s+keh\s+raha\s+ke|(?:complaint|shikayat)\s+nahi\s+kar\s+rah[ae]|it\s+is\s+(?:not\s+true|false)\s+that|there\s+is\s+no\s+current\s+(?:issue|fault)|i\s+am\s+not\s+reporting)\b|(?:یہ\s+(?:بات\s+درست\s+نہیں|شکایت\s+غلط)\s+کہ|میں\s+یہ\s+نہیں\s+کہہ\s+رہا\s+کہ)/iu;
const historical=/\b(?:pehle|purani\s+shikayat|purana\s+masla|previously|the\s+(?:earlier|old)\s+(?:issue|complaint|report))\b|(?:پہلے|پرانی\s+شکایت)/iu;
const complete=/\b(?:theek\s+ho\s+(?:gaya|gayi|chuka|chuki)\s+hai|hal\s+ho\s+gaya\s+hai|kaam\s+mukammal\s+ho\s+gaya|repair\s+is\s+complete|(?:issue|problem)\s+(?:has\s+now\s+been\s+fixed|is\s+gone)|it\s+has\s+been\s+resolved)\b|(?:ٹھیک\s+ہو\s+چکا\s+ہے|مسئلہ\s+حل\s+ہو\s+گیا\s+ہے|کام\s+مکمل\s+ہو\s+گیا)/iu;
const recurrence=/\b(?:still\s+(?:broken|not\s+working)|abhi\s+bhi|phir\s+se|dobara\s+(?:band|kharab)|again\s+(?:broken|not\s+working))\b/iu;
const irrelevant=/\b(?:landlord|private\s+(?:dispute|jhagra)|personal\s+(?:dispute|jhagra)|wi-fi|wifi|internet\s+provider)\b/iu;
const order=(s:Iterable<Dept>)=>[...new Set(s)].sort();
const fault=/\b(?:band|toot\w*|broken|damaged|kharab|leak\w*|burst|phat\w*|overflow\w*|choke\w*|blocked|missing|ghalat|wrong|unsafe|illegal|qabza|crack\w*|dara+r\w*|nahi\s+(?:aa|jal|uth|kar|chal)|not\s+(?:working|collected)|stopped|jam|jal\w*|burn\w*|smoke|dhuwan|dhuan|trip\w*|gir\w*|jama|badboo|badbudaar|ganda|kala|kat\w*|kaat\w*|resumed)\b/iu;
function roleText(s:string){
 // V4 canonicalization is useful for domain evidence, not as the sole
 // source of role semantics. Test both raw and normalized strings.
 return [s,normalizeV4(s)];
}
const has=(p:RegExp,s:string)=>roleText(s).some(t=>p.test(t));
export function decideScoped(input:string,artifact:V11ModelArtifact,prototype:Prototype,model:Model,t:Thresholds):Decision{
 const review=(reason:string,learned:Dept[]=[]):Decision=>({state:"review",departments:[],reason,agreement:false,learned,confidence:"uncertain"});
 if(typeof input!=="string"||!input.trim()||input.length>8192||input.trim().split(/\s+/u).length>200||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u.test(input))return {...review("INPUT_LIMIT"),state:"invalid"};
 try{
 if(has(irrelevant,input)||has(uncertain,input))return review("EXPLICIT_UNCERTAINTY");
 const groups=input.trim().split(boundary);
 if(groups.length>12||groups.some(s=>!s.replace(/[.!?;۔,\s]/gu,"")))return review("UNACCOUNTED_SCOPE");
 const selected=new Set<Dept>(),learnedSet=new Set<Dept>();
 let agreement=true,units=0;
 for(const group of groups){
  if(has(denial,group)){
   // Do not let a denial suppress a second independently punctuated fault.
   // A suffix after the denials in this grammar is non-actionable unless
   // it contains a new named asset with its own compatible fault.
   const parts=group.split(/[.!?;۔؛\n]+/u).filter(x=>x.trim());
   const d=parts.findIndex(x=>has(denial,x));
   if(d<0)return review("DENIAL_SCOPE");
   if(parts.slice(d+1).some(x=>ontologyEvidence(x).some(a=>a.fault&&!a.context)))return review("DENIAL_SCOPE_CONFLICT");
   if(parts.slice(0,d).some(x=>ontologyEvidence(x).some(a=>a.fault&&!a.context)))return review("DENIAL_SCOPE_CONFLICT");
   units++;continue;
  }
  if(has(historical,group)&&has(complete,group)){
   if(has(recurrence,group))return review("UNCONFIRMED_RECURRENCE");
   // Completion must refer to only one active subject; do not suppress
   // other complaints in the same unseparated unit.
   const owned=ontologyEvidence(group).filter(a=>a.fault&&!a.context);
   if(new Set(owned.map(a=>a.department)).size>1)return review("COMPLETION_SCOPE_CONFLICT");
   units++;continue;
  }
  let g=group;
  const cm=causal.exec(g);
  if(cm&&cm.index>0)g=g.slice(0,cm.index);
  if(cm&&cm.index===0)return review("UNBOUND_CAUSE");
  const scoped=decideV4(g,artifact,prototype,{score:.12,margin:.02});
  const q=predict(g,model),learned=order(DEPTS.filter(d=>q.active[d]>=t.active));
  for(const d of learned)learnedSet.add(d);
  let ds:Dept[]=[];
  if(scoped.state==="ready")ds=scoped.departments;
  else{
   // Recover only a unique, compatible asset with another statistical
   // signal. Never route unknown or multiple conflicting owners.
   const normal=normalizeV4(g),owned=order(ontologyEvidence(normal).filter(a=>a.fault&&!a.context).map(a=>a.department));
   if(scoped.reason==="DEPARTMENT_CAP"||scoped.reason==="UNRESOLVED_ASSERTION"||scoped.reason==="UNACCOUNTED_INDEPENDENT_UNIT")return review("V4_SAFETY_DEFER",order(learnedSet));
   if(owned.length!==1||!fault.test(normal))return review("UNBOUND_ACTIVE_FAULT",order(learnedSet));
   const statistical=classifyV11(normal,artifact).departments;
   const p=classifyPrototype(normal,prototype);
   if(!statistical.includes(owned[0])||!p.some(x=>x.dept===owned[0]&&x.score>=.18))return review("INSUFFICIENT_RECOVERY_EVIDENCE",order(learnedSet));
   ds=owned;
  }
  // A confident learned extra department with actual owned-fault evidence
  // may indicate omitted independent work. Defer rather than invent it.
  if(DEPTS.some(d=>!ds.includes(d)&&q.active[d]>=.85&&ontologyEvidence(g).some(a=>a.department===d&&a.fault&&!a.context)))return review("HIGH_CONFIDENCE_CONFLICT",order(learnedSet));
  if(!same(ds,learned))agreement=false;
  for(const d of ds)selected.add(d);
  units++;
  if(selected.size>2)return review("DEPARTMENT_CAP",order(learnedSet));
 }
 if(!units||!selected.size)return review("NO_ACTIVE_ISSUE",order(learnedSet));
 return {state:"ready",departments:order(selected),reason:"SCOPED_GRAPH_EVIDENCE",agreement,learned:order(learnedSet),confidence:agreement?"agreement":"learned_only"};
 }catch{return review("INFERENCE_FAILURE");}
}
