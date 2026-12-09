// Experimental research-only policy. Never invoked by production.
import { assessComplaintDraft, normalizeRomanUrduText, segmentSpansWithOffsets } from '../../../supabase/functions/_shared/v11-engine.ts';
import { applyV30_1RoutingGuard } from './v30_1-routing-guard.ts';
const causal = /\b(?:jis\s+(?:ki|ke|se)|iski\s+wajah|is\s+ki\s+wajah|us\s+ki\s+wajah|ki\s+wajah\s+se|ke\s+bais|is\s+liye|isliye|natije\s+mein|due\s+to|because\s+of|as\s+a\s+result)\b/i;
const explicitIndependent = /\b(?:alag\s+se|doosr[aei]\s+(?:masl[ae]|issue|problem|shikayat)|teesr[aei]\s+(?:masl[ae]|issue|problem|shikayat)|is\s*ke\s*ilawa|iske\s+ilawa|separate|independent|in\s+addition)\b/i;
const localFault = /\b(?:band|ghayab|gayab|ghaib|kharab|khrab|toot\w*|tut\w*|phat\w*|leak\w*|chok\w*|jam|overflow|risao|daraar|darar|damage\w*|gir\w*|jal\w*|bujh\w*|nahi|nhi|nai|kam|illegal|baghair|jama|latak\w*|ukhar\w*|dhans\w*)\b/i;
const contextOnly = /\b(?:theek\s+(?:hai|hy|he|hain)|koi\s+(?:masla|issue|nuqs|problem)\s+nahi|sirf\s+(?:naam|hawala)|pehle\s+hi\s+(?:theek|hal|uth)|pata\s+nahi|maloom\s+nahi|shayad|mumkin\s+hai)\b/i;
const roadFault = /\b(?:potholes?|khadd\w*|gaddh?\w*|(?:sarak|sadak|road|footpath|pul)\s+(?:(?:bhi|bilkul|ka|ki|se|bohat|bht|par|pe|mein|me)\s+){0,4}(?:toot\w*|tut\w*|phat\w*|damage\w*|dhans\w*|ukhar\w*|kharab|khrab|crack\w*))\b/i;
const waterFault = /\b(?:gutter|gatar|sewer\w*|manhole|(?:main|public|sarkari|supply)\s+(?:water\s+)?(?:pipe|line)|pani\s+ki\s+supply|nal\s+(?:mein|se))\b/i;
const domainMotor = /\b(?:motor|pump|tanki)\b/i;
const surfaceSymptom = /\b(?:traffic|jama|geeli|wet|beh\s+raha|beh\s+rahi|gari\w*\s+phans)\b/i;
function split(text, broad) {
 const basic=segmentSpansWithOffsets(text).map(x=>x[2].trim());
 return (broad?basic.flatMap(x=>x.split(/\s+(?:aur|or|plus|and)\s+|,\s*/i)):basic).map(x=>x.trim()).filter(x=>x.split(/\s+/).length>=3).slice(0,12);
}
export function evaluatePolicy(text,model,config={}){
 const u=assessComplaintDraft(text,model);
 if(u.state==='invalid')return {predicted:[],review:true};
 let predicted=[...(u.state==='ready'?u.departments:u.prediction.departments)];
 const original=new Set(predicted);
 const excluded=new Set(u.prediction.suppressedDepartments??[]);
 const originalGuard=applyV30_1RoutingGuard(text,predicted);
 const norm=normalizeRomanUrduText(text);
 const hasCause=causal.test(norm);
 const hasIndependent=explicitIndependent.test(norm);
 const candidates=new Map();
 if(config.clause && !hasCause && u.prediction.reviewReason!=='OUT_OF_SCOPE'){
  for(const span of split(text,config.clause==='broad')){
   const n=normalizeRomanUrduText(span);
   if(!localFault.test(n)||contextOnly.test(n))continue;
   const v=assessComplaintDraft(span,model);
   if(v.state!=='ready'||v.departments.length!==1)continue;
   const d=v.departments[0];
   if(excluded.has(d))continue;
   const p=v.prediction.rawProbabilities?.[d]??0;
   const grounded=v.prediction.ruleSelectedDepartments?.includes(d)??false;
   if(grounded||p>=config.minProb)candidates.set(d,Math.max(candidates.get(d)??0,p));
  }
  if(candidates.size>=2){
   predicted=[...new Set([...predicted,...candidates.keys()])].sort();
  }
 }
 // Only suppress narrowly defined downstream consequences. A separate
 // explicitly signaled independent fault prevents suppression.
 if(config.causal && hasCause && !hasIndependent){
  if(predicted.includes('kelectric')&&predicted.includes('kwsc')&&domainMotor.test(norm)&&!waterFault.test(norm))predicted=predicted.filter(d=>d!=='kwsc');
  if(predicted.includes('kwsc')&&predicted.includes('kmc')&&surfaceSymptom.test(norm)&&!roadFault.test(norm))predicted=predicted.filter(d=>d!=='kmc');
 }
 const guard=applyV30_1RoutingGuard(text,predicted);
 // Never override clarification, existing hold, out-of-scope, or >2 routing.
 let review=u.state!=='ready'||u.prediction.needsReview||!predicted.length||predicted.length>2||originalGuard.hold||guard.hold;
 const raw=u.prediction.rawProbabilities??{};
 const third=Object.values(raw).filter(Number.isFinite).sort((a,b)=>b-a)[2]??0;
 if(config.third!=null&&third>=config.third)review=true;
 // An unconfirmed extra domain on clause evidence is triage-only unless
 // policy validation allows the full prediction and all existing gates pass.
 if(config.holdAdded&&predicted.some(d=>!original.has(d)))review=true;
 return {predicted,review};
}
