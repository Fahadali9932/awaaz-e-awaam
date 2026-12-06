/** Conservative policy: a candidate can veto an assignment, never expand it.
 * The current V11 clarification/ownership/PII/geographic checks remain authoritative.
 * Pure function. No network, logging, persistence or user input trust.
 */
import type { UnderstandingResult } from "../../../../../supabase/functions/_shared/v11-engine.ts";
const KNOWN=new Set<string>(["kelectric","kmc","kwsc","sbca","ssgc","sswmb"]);
export type CandidateDecision={predicted:readonly string[];review:boolean};
export function guardedDecision(legacy:UnderstandingResult,candidate:CandidateDecision|null):UnderstandingResult{
 if(legacy.state!=="ready")return legacy;
 const p=legacy.prediction;
 const hold=():UnderstandingResult=>({state:"review",reason:"UNCERTAIN_DEFECT",prediction:{...p,needsReview:true,reviewReason:"UNCERTAIN_DEFECT"}});
 const a=legacy.departments;
 if(p.needsReview||a.length<1||a.length>2||new Set(a).size!==a.length||a.some(d=>!KNOWN.has(d)))return hold();
 if(!candidate||candidate.review!==false||!Array.isArray(candidate.predicted))return hold();
 const b=candidate.predicted;
 if(b.length<1||b.length>2||new Set(b).size!==b.length||b.some(d=>!KNOWN.has(d)))return hold();
 if(a.length!==b.length||a.some(d=>!b.includes(d)))return hold();
 return legacy;
}
