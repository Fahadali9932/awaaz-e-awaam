/**
 * Phase A shadow policy. Uses the frozen V11 engine, no network or storage.
 * This module is NOT imported by any production endpoint.
 */
import {
  assessComplaintDraft, analyzeComplaintRelationAware, normalizeRomanUrduText,
  ambiguousWaterPower, ambiguousLandmarkAsset, ambiguousIncompleteSecondary,
  type DepartmentId, type IssueCandidate, type UnderstandingResult, type V11ModelArtifact,
} from "../../supabase/functions/_shared/v11-engine.ts";
import {projectComplaint,mapInterval,type Projection} from "./projection.ts";

const allowed = new Set<DepartmentId>(["kmc","kwsc","kelectric","ssgc","sswmb","sbca"]);
const MAX_CHARS = 8192;
const MAX_SEGMENTS = 12;
const MAX_WORDS = 200;

export type EvidenceStatus = "active" | "negated" | "resolved" | "consequence" | "context" | "uncertain";
export type Evidence = { department: DepartmentId; start: number; end: number; status: EvidenceStatus; source: "whole" | "independent"; fallback: boolean };
export type Segment = {start: number; end: number; text: string};
export type Decision = {
  state: "ready" | "review" | "ask" | "invalid";
  departments: DepartmentId[];
  proposed: DepartmentId[];
  reason: string;
  baselineState: UnderstandingResult["state"] | "not_run";
  baselineDepartments: DepartmentId[];
  evidence: Evidence[];
  confidence: "corroborated" | "rule_only" | "uncertain";
  // Raw V11 classifier scores are not a calibrated probability of routing correctness.
  scoreEvidence: Partial<Record<DepartmentId, number>>;
};

const uniq = (ds: Iterable<DepartmentId>): DepartmentId[] => [...new Set(ds)].sort();
const same = (a: DepartmentId[], b: DepartmentId[]) => a.length === b.length && a.every((d,i)=>d===b[i]);
const validDept = (d: unknown): d is DepartmentId => typeof d === "string" && allowed.has(d as DepartmentId);

export function evidenceStatus(c: IssueCandidate): EvidenceStatus {
  if(c.is_historical_or_resolved) return "resolved";
  if(c.negation_scope || c.mention_type === "negated_mention") return "negated";
  if(c.causal_relationship === "consequence_of_root" || c.mention_type === "consequence") return "consequence";
  if(c.is_contextual_landmark || c.mention_type === "spatial_landmark" || c.mention_type === "recipient_mention") return "context";
  if(c.is_actionable && c.mention_type === "actionable_defect" && c.defect_evidence.length) return "active";
  return "uncertain";
}

// Only explicit independence markers split the complaint. Generic conjunctions
// and causal connectors remain intact for the underlying relation engine.
export function independentSegments(text: string): Segment[] {
  const separator = /\b(?:aur\s+alag\s+se|alag\s+se|is\s+ke\s+ilawa|doosra\s+masla(?:\s+yeh?\s+hai\s+ke)?|teesra\s+masla|separately|in\s+addition|another\s+(?:issue|problem)(?:\s+is)?|independently|plus)\b|(?:اس کے علاوہ|علاوہ ازیں|الگ سے|دوسرا مسئلہ)/giu;
  const out: Segment[]=[];
  let from=0;
  function add(start:number,end:number) {
    while(start<end && /[\s,;:]/u.test(text[start]))start++;
    while(end>start && /\s/u.test(text[end-1]))end--;
    if(start<end)out.push({start,end,text:text.slice(start,end)});
  }
  for(const m of text.matchAll(separator)){
    if(out.length>=MAX_SEGMENTS)break;
    add(from,m.index!);
    from=m.index!+m[0].length;
  }
  add(from,text.length);
  return out;
}

function collect(candidates: IssueCandidate[], offset:number, length:number, source: Evidence["source"],projection?:Projection): Evidence[] {
  const evidence: Evidence[]=[];
  for(const c of candidates){
    if(!validDept(c.department)) continue;
    if(!Number.isInteger(c.span_start)||!Number.isInteger(c.span_end)||c.span_start<0||c.span_end<c.span_start||c.span_end>length)continue;
    const interval=projection?mapInterval(projection,c.span_start,c.span_end):[c.span_start,c.span_end];
    if(!interval)continue;
    evidence.push({department:c.department,start:offset+interval[0],end:offset+interval[1],status:evidenceStatus(c),source,fallback:c.span_id.startsWith("iss_fb_")});
  }
  return evidence;
}

// An explicit completed repair is not merely a historical mention. Require
// an affirmative terminal completion in its own source span. Questions,
// reported speech, uncertainty, conditional language and recurrence are vetoes.
export function explicitCompletedRepair(span:string):boolean {
  if(/[?"'“”‘’]/u.test(span))return false;
  const t=normalizeRomanUrduText(span).trim().replace(/[.,;!]+$/u,"").trim();
  if(/\b(?:shayad|agar|kaash|mumkin|kaha|kehta|kehte|bataya|sun[ai]|lagta|umeed|claim|claimed|allegedly|reported|reportedly|maybe|perhaps|if|whether|again|still|abhi\s+bhi|phir|dubara|dobara|lekin|magar|but|however|nahi\s+hua|nahi\s+hui|not\s+fixed|not\s+repaired)\b/i.test(t))return false;
  return /\b(?:theek|hal|solve|repair|fix)\s+ho\s*(?:gay[ai]|gayee|chuk[ai])\s+(?:hai|hain)$/i.test(t)
    || /\b(?:is|has\s+been|was)\s+(?:fully\s+)?(?:fixed|repaired|resolved|restored)\s*(?:now|already)?$/i.test(t);
}

export function decidePhaseA(input: string, artifact: V11ModelArtifact): Decision {
  const evidence: Evidence[]=[];
  const scoreEvidence: Decision["scoreEvidence"]={};
  let baselineState: Decision["baselineState"]="not_run";
  let baselineDepartments: DepartmentId[]=[];
  const finish=(state:Decision["state"],reason:string,proposed:DepartmentId[]=[],confidence:Decision["confidence"]="uncertain"):Decision=>({
    state, departments:state==="ready"?proposed:[], proposed,reason,baselineState,baselineDepartments,evidence,confidence,scoreEvidence,
  });
  if(typeof input!=="string" || input.length>MAX_CHARS || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u.test(input)) return finish("invalid","INPUT_LIMIT_OR_CONTROL");
  const text=input.trim();
  if(!text) return finish("invalid","EMPTY");
  if(text.split(/\s+/u).length>MAX_WORDS)return finish("invalid","WORD_LIMIT");
  try {
    const baseline=assessComplaintDraft(text,artifact);
    baselineState=baseline.state;
    if(baseline.state==="invalid")return finish("invalid",baseline.reason);
    baselineDepartments=baseline.state==="ready"?uniq(baseline.departments):[];
    // Never replace a mandatory baseline review or a safety/historical question
    // with a different interpretation simply because an alias matched.
    const projection=projectComplaint(text);
    const changed=projection.text!==text;
    const lexicalAllowed=baseline.state==="ask"&&baseline.question.id==="describe_issue"&&baseline.prediction.reviewReason==="UNCERTAIN_DEFECT";
    const useProjection=changed&&(baseline.state==="ready"||lexicalAllowed);
    const base=useProjection?assessComplaintDraft(projection.text,artifact):baseline;
    if(base.state==="invalid")return finish("review","PROJECTION_INVALID");
    const p=base.prediction;
    evidence.push(...collect(p.issueCandidates,0,useProjection?projection.text.length:text.length,"whole",useProjection?projection:undefined));
    const active=uniq(evidence.filter(e=>e.status==="active").map(e=>e.department));
    const original=uniq(p.departments.filter(validDept));
    const chunks=independentSegments(text);
    if(chunks.length>MAX_SEGMENTS)return finish("review","SEGMENT_LIMIT",active);
    // Do not split on a leading independence marker and treat a fragment as a new issue.
    const hasExplicitBoundary=chunks.length>1;
    const locallyConfirmed=new Set<DepartmentId>();
    const locallyObserved=new Set<DepartmentId>();
    let unresolvedSegment=false;
    if(hasExplicitBoundary){
      for(const chunk of chunks){
        const localProjection=projectComplaint(chunk.text);
        const local=analyzeComplaintRelationAware(localProjection.text);
        const localEvidence=collect(local.issue_candidates,chunk.start,localProjection.text.length,"independent",localProjection);
        evidence.push(...localEvidence);
        const localActive=uniq(localEvidence.filter(e=>e.status==="active"&&!e.fallback).map(e=>e.department));
        // A purely contextual or explicitly resolved segment is not a new repair.
        if(localActive.length===0){
          if(!localEvidence.length||localEvidence.some(e=>e.status==="uncertain"))unresolvedSegment=true;
          continue;
        }
        for(const d of localActive)locallyObserved.add(d);
        const assessment=assessComplaintDraft(localProjection.text,artifact);
        if(assessment.state!=="ready"||assessment.prediction.needsReview||!same(uniq(assessment.departments),localActive)){
          unresolvedSegment=true;continue;
        }
        for(const d of localActive){
          const raw=assessment.prediction.rawProbabilities[d];
          const threshold=artifact.thresholds[d];
          if(Number.isFinite(raw)&&Number.isFinite(threshold)&&raw>=threshold){
            locallyConfirmed.add(d);
            scoreEvidence[d]=Math.max(scoreEvidence[d]??0,raw);
          }
        }
      }
    }
    const proposed=uniq([...active,...original,...locallyObserved]);
    // Explicit completed-repair language can resolve only the historical
    // question, without manufacturing a clarification answer. Other baseline
    // safety gates and ambiguity questions remain mandatory.
    const historicalTarget=base.state==="ask"&&base.question.id==="resolved_historical_relation"?base.question.targetDept:null;
    const historical=evidence.filter(e=>e.source==="whole"&&e.status==="resolved");
    const resolvedProof=historicalTarget!==null&&!p.needsReview&&original.length>0&&historical.length>0
      && historical.some(e=>e.department===historicalTarget)
      && historical.every(e=>!original.includes(e.department)&&!/^\s*[?؟]/u.test(text.slice(e.end))&&explicitCompletedRepair(text.slice(e.start,e.end))
        && !historical.some(other=>other.department!==e.department&&other.start===e.start&&other.end===e.end))
      && !ambiguousWaterPower(text,p)&&!ambiguousLandmarkAsset(p)&&!ambiguousIncompleteSecondary(text,p)
      && !unresolvedSegment;
    const seedDepartments=resolvedProof?original:base.state==="ready"?uniq(base.departments):[];
    if(/\b(?:alag\s+se|is\s+ke\s+ilawa|separately|in\s+addition|another\s+(?:issue|problem)(?:\s+is)?|independently)\W*$/iu.test(text))return finish("review","DANGLING_INDEPENDENCE",proposed);
    if(proposed.length>2||p.departments.length>2)return finish("review","DEPARTMENT_CAP",proposed);
    if(base.state==="review")return finish("review",base.reason,proposed);
    if(base.state==="ask"&&!resolvedProof)return finish("ask",base.question.id,proposed);
    if(p.needsReview)return finish("review",p.reviewReason??"BASELINE_REVIEW",proposed);
    if((base.state==="ready"?base.departments:p.departments).some(d=>!validDept(d)))return finish("review","UNKNOWN_DEPARTMENT",proposed);
    if(unresolvedSegment)return finish("review","UNRESOLVED_INDEPENDENT_SEGMENT",proposed);
    if(!seedDepartments.length)return finish("review","NO_BASELINE_ROUTE",proposed);
    // Require active, scoped evidence for every final department. An independently
    // corroborated explicit clause can recover a diluted second complaint.
    if(seedDepartments.some(d=>!active.includes(d)&&!locallyConfirmed.has(d)))return finish("review","UNGROUNDED_ROUTE",proposed);
    const candidate=uniq([...seedDepartments,...locallyConfirmed]);
    if([...active,...locallyObserved].some(d=>!candidate.includes(d)))return finish("review","UNROUTED_ACTIVE_EVIDENCE",proposed);
    if(candidate.length>2)return finish("review","DEPARTMENT_CAP",proposed);
    // A contradicted contextual/causal/negative mention is not enough on its own;
    // require an independently confirmed separate active clause in that case.
    for(const d of candidate){
      const ds=evidence.filter(e=>e.department===d && e.source==="whole");
      if(ds.some(e=>e.status!=="active")&&!locallyConfirmed.has(d)){
        return finish("review","CONFLICTING_SCOPE",proposed);
      }
      const raw=p.rawProbabilities[d];
      if(Number.isFinite(raw))scoreEvidence[d]=Math.max(scoreEvidence[d]??0,raw);
    }
    const corroborated=candidate.every(d=>Number.isFinite(scoreEvidence[d])&&Number.isFinite(artifact.thresholds[d])&&scoreEvidence[d]!>=artifact.thresholds[d]);
    return finish("ready",resolvedProof?"EXPLICIT_RESOLVED_PROOF":useProjection&&base.state==="ready"&&!same(candidate,baselineDepartments)?"LEXICAL_GROUNDING_PROOF":same(candidate,baselineDepartments)?"GROUNDED_BASELINE":"RECOVERED_EXPLICIT_INDEPENDENT",candidate,corroborated?"corroborated":"rule_only");
  } catch {
    return finish("review","INFERENCE_FAILURE");
  }
}
