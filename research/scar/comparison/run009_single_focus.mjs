// Single-department repair experiment. Strip only complete, explicitly healthy context clauses.
import {assessComplaintDraft,normalizeRomanUrduText} from './archive/supabase/functions/_shared/v11-engine.ts';
import {applyV30_1RoutingGuard} from './archive/tools/ai_factory/run007/v30_1-routing-guard.ts';
import {clausePolicy} from './run009_clause_policy.mjs';
const healthy=/^(?:(?:hamar[ei]|ghar\s+ki|mohallay\s+ki)\s+)?(?:(?:sarak|road|pani(?:\s+ki\s+supply)?|bijli(?:\s+ki\s+supply)?|gas(?:\s+ki\s+supply)?|imarat|building)\s+(?:bilkul\s+)?theek\s+hai|(?:gas|bijli|light|pani)\s+aa\s+rah[ai]\s+hai|(?:kachra|koora)\s+uth\s+chuka\s+hai|(?:imarat|building)\s+mein\s+koi\s+(?:kharabi|masla)\s+nahi(?:\s+hai)?)$/i;
const unsafe=/\b(?:agar|shayad|kyunke|kyunki|wajah\s+se|jis\s+ki|ya|doosra\s+masla|alag\s+se)\b/i;
export function singleFocus(text,model){
 const original=clausePolicy(text,model);
 const n=normalizeRomanUrduText(text).trim();
 if(unsafe.test(n)||applyV30_1RoutingGuard(text,original.predicted).hold)return original;
 const parts=n.split(/\b(?:lekin|magar|jabke|jab\s+ki)\b/i).map(s=>s.trim().replace(/[.!?;,]+$/,'').trim());
 if(parts.length!==2)return original;
 const states=parts.map(p=>healthy.test(p));
 if(states.filter(Boolean).length!==1)return original;
 const active=parts[states[0]?1:0];
 const u=assessComplaintDraft(active,model);
 if(u.state!=='ready'||u.departments.length!==1||!u.prediction.ruleSelectedDepartments?.includes(u.departments[0]))return original;
 if(applyV30_1RoutingGuard(active,u.departments).hold)return original;
 // Never erase an explicitly identified independent issue in the supposedly healthy clause.
 const h=assessComplaintDraft(parts[states[0]?0:1],model);
 if(h.prediction?.ruleSelectedDepartments?.length)return original;
 return {predicted:u.departments,review:false};
}
