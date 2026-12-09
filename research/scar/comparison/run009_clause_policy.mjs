// Research alternative: independently assess explicitly coordinated fault clauses.
// Preserve the original candidate's mandatory guard; do not use a high raw score alone.
import { assessComplaintDraft, normalizeRomanUrduText, segmentSpansWithOffsets } from './archive/supabase/functions/_shared/v11-engine.ts';
import { applyV30_1RoutingGuard } from './archive/tools/ai_factory/run007/v30_1-routing-guard.ts';
import { evaluatePolicy } from './archive/tools/ai_factory/run007/run010-policy.mjs';
const cause=/\b(?:jis\s+(?:ki|ke|se)|wajah\s+se|iski\s+wajah|is\s+liye|isliye|ke\s+bais|natije\s+mein|because|due\s+to)\b/i;
const separator=/[;.!?]+|\b(?:aur\s+(?:saath|sath)\s+(?:hi|sath)|saath\s+hi|sath\s+hi|aur\s+alag\s+se|doosr[aei]\s+(?:shikayat|masl[ae]|issue)|iske\s+ilawa|is\s+ke\s+ilawa|aur|or|plus)\b/gi;
const normal=/\b(?:koi\s+(?:masla|kharabi|issue)\s+nahi|(?:bilkul\s+)?theek\s+hai|pehle\s+hi\s+uth\s+chuka)\b/i;
const restored=/^(?:(?:kal|pehle|subah)\s+)?(gas|bijli|light|pani)\s+(?:band|nahi)\s+(?:tha|thi)\s+(?:lekin\s+|magar\s+)?ab\s+(?:(gas|bijli|light|pani)\s+)?(?:aa\s+rah[ai]|theek)\s+hai[.!?]*$/i;
export function clausePolicy(text,model){
  const base=evaluatePolicy(text,model,{}), full=assessComplaintDraft(text,model), normalized=normalizeRomanUrduText(text).trim();
  const match=normalized.match(restored);
  if(match&&(!match[2]||match[1]===match[2])) return {predicted:[],review:true};
  if(full.state==='invalid'||full.prediction?.reviewReason==='OUT_OF_SCOPE'||cause.test(normalized))return base;
  if(applyV30_1RoutingGuard(text,base.predicted).hold)return base;
  // Only explicit coordinated clauses; normal state and historical mentions are not extra faults.
  const parts=normalized.split(separator).map(s=>s.trim()).filter(Boolean);
  if(parts.length<2||parts.length>8)return base;
  const detected=new Set();
  let groundedCount=0;
  for(const part of parts){
    if(normal.test(part))continue;
    const u=assessComplaintDraft(part,model);
    if(u.state!=='ready'||u.departments.length!==1)continue;
    const d=u.departments[0],p=u.prediction;
    const evidence=p.ruleSelectedDepartments?.includes(d);
    if(!evidence)continue;
    detected.add(d);groundedCount++;
  }
  if(detected.size>2)return {predicted:[...detected].sort(),review:true};
  if(detected.size!==2||groundedCount<2)return base;
  const combined=[...detected].sort();
  if(base.predicted.some(d=>!detected.has(d)))return {predicted:[...new Set([...base.predicted,...combined])].sort(),review:true};
  if(applyV30_1RoutingGuard(text,combined).hold)return {predicted:combined,review:true};
  // Never override a historical/landmark/secondary/causal clarification or explicit review.
  if(full.state==='review'||(full.state==='ask'&&full.question.id!=='describe_issue'))return base;
  return {predicted:combined,review:false};
}
