// Frozen Run009 candidate. Activation is explicit; the existing engine remains the default.
import model from "./model.json" with { type: "json" };
import { assessComplaintDraft, resolveComplaintClarification, type V11ModelArtifact, type ClarificationAnswer, type UnderstandingResult } from "./archive/supabase/functions/_shared/v11-engine.ts";
import { applyV30_1RoutingGuard } from "./archive/tools/ai_factory/run007/v30_1-routing-guard.ts";
const artifact = model as unknown as V11ModelArtifact;
export const RUN009_CHECKSUM = "42193be4d8a4127408225adf6b6388ce810475499219bf9c6d32482882554a4a";
if (artifact.sha256_checksum !== RUN009_CHECKSUM) throw new Error("Run009 artifact identity mismatch");

export function assessRun009(text: string, answer?: ClarificationAnswer): UnderstandingResult {
  const result = answer ? resolveComplaintClarification(text, answer, artifact) : assessComplaintDraft(text, artifact);
  if (result.state === "invalid") return result;
  const prediction = {...result.prediction, modelVersion: "run009", decisionPolicy: "run009_frozen_reference"};
  if (result.state !== "ready") return {...result, prediction};
  // Equivalent to evaluatePolicy(text, model, {}) for unclarified drafts.
  // Clarified drafts retain historical clarification semantics and the review-only guard.
  const guard = applyV30_1RoutingGuard(text, result.departments);
  if (prediction.needsReview || result.departments.length === 0 || result.departments.length > 2 || guard.hold) {
    const reason = guard.reason ?? prediction.reviewReason ?? "RUN009_REVIEW_REQUIRED";
    return {state: "review", reason, prediction: {...prediction, needsReview: true, reviewReason: reason}};
  }
  return {...result, prediction};
}
