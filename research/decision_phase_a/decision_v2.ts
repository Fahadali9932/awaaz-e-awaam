/**
 * Phase A v2 research candidate. The scoped assertion graph is authoritative
 * for active repairs; the frozen V11 hybrid supplies independent corroboration.
 * No production endpoint imports this module.
 */
import {decidePhaseA,type Decision,type Evidence} from "./engine.ts";
import {analyzeAssertions} from "./assertions.ts";
import {type V11ModelArtifact,type DepartmentId} from "../../supabase/functions/_shared/v11-engine.ts";

const same=(a:DepartmentId[],b:DepartmentId[])=>a.length===b.length&&a.every((d,i)=>d===b[i]);
const ordered=(a:Iterable<DepartmentId>)=>[...new Set(a)].sort();
const privateDispute=/\b(?:landlord|kiray[ae]dar|tenant|private\s+(?:jhagra|dispute)|personal\s+(?:jhagra|dispute|paise)|padosi\s+se\s+personal|wifi|wi-fi|internet\s+provider)\b/i;
export function decidePhaseA2(input:string,artifact:V11ModelArtifact):Decision {
 const old=decidePhaseA(input,artifact);
 if(old.state==="invalid")return old;
 const safeReview=(reason:string,evidence:Evidence[]=old.evidence,proposed:DepartmentId[]=old.proposed):Decision=>({...old,state:"review",departments:[],reason,proposed,evidence,confidence:"uncertain"});
 if(old.reason==="INFERENCE_FAILURE"||old.reason==="OUT_OF_SCOPE"||old.reason==="SEGMENT_LIMIT")return safeReview(old.reason);
 const text=input.trim();
 try{
  const a=analyzeAssertions(text);
  const evidence:Evidence[]=a.assertions.map(x=>({department:x.department,start:x.start,end:x.end,status:x.status,source:"independent",fallback:false}));
  const proposed=ordered([...a.active,...old.proposed]);
  // Neither a high statistical score nor a clause pattern authorizes a route
  // when facts are explicitly uncertain, absent, or exceed the hard cap.
  if(privateDispute.test(text))return safeReview("OUT_OF_SCOPE_CONTEXT",evidence,proposed);
  if(a.uncertain||!a.coverage)return safeReview(a.reason??"UNRESOLVED_ASSERTION",evidence,proposed);
  if(a.active.length>2)return safeReview("DEPARTMENT_CAP",evidence,proposed);
  if(!a.active.length)return safeReview("NO_ACTIVE_ASSERTION",evidence,proposed);
  if(old.reason==="DEPARTMENT_CAP"&&old.proposed.some(d=>!a.active.includes(d)&&!a.assertions.some(x=>x.department===d&&x.status!=="active")))return safeReview("UNRESOLVED_CAP_DISAGREEMENT",evidence,proposed);
  // A disagreement is not a calibrated probability. The independently
  // detected predicate is the evidence; V11 agreement is a separate signal.
  const agree=old.state==="ready"&&same(old.departments,a.active);
  const scores=a.active.every(d=>Number.isFinite(old.scoreEvidence[d])&&Number.isFinite(artifact.thresholds[d])&&old.scoreEvidence[d]!>=artifact.thresholds[d]);
  const reason=agree?"ASSERTION_AGREEMENT":"ASSERTION_RECONCILIATION";
  return {...old,state:"ready",departments:a.active,proposed:a.active,reason,evidence,confidence:agree&&scores?"corroborated":"rule_only"};
 }catch{
  return safeReview("ASSERTION_INFERENCE_FAILURE");
 }
}
