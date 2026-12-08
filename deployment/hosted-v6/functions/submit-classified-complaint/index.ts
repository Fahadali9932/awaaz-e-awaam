import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import model from "./v11_model.json" with { type: "json" };
import {
  classifyV11RelationAware,
  assessComplaintDraft,
  resolveComplaintClarification,
  checkHazard,
  type V11ModelArtifact,
  type ClarificationAnswer,
  type DepartmentId,
  type V11RelationAwareResult,
  type UnderstandingResult,
} from "../_shared/v11-engine.ts";
import { processComplaintPrivacy } from "./privacy-engine.ts";
import { applyV6Gate, v6Health, V6_POLICY, V6_SOURCE } from "../_shared/v6-gate.ts";
import { classify as classifyFinal20K, initialize as initializeFinal20K, MODEL_SHA as FINAL20K_SHA } from "./final20k-runtime.ts";
import final20kSelftest from "./final20k-selftest.json" with { type: "json" };

const FINAL20K_POLICY = "agreement-only-review-first-v1";
const FINAL20K_DEPTS = new Set<string>(["kelectric","kmc","kwsc","sbca","ssgc","sswmb"]);
let hostedHealth: {ok:boolean;modelSha:string;matched:number;cases:number;mode:string}|null=null;
async function final20kHealth() {
  if (hostedHealth) return hostedHealth;
  await initializeFinal20K();
  let matched=0;
  for (const f of final20kSelftest) {
    const p=classifyFinal20K(f.text);
    if (p.review===f.review && JSON.stringify(p.predicted)===JSON.stringify(f.predicted)) matched++;
  }
  const result={ok:matched===final20kSelftest.length,modelSha:FINAL20K_SHA,matched,cases:final20kSelftest.length,mode:FINAL20K_POLICY};
  if(result.ok)hostedHealth=result;
  return result;
}
import { applyV30_1RoutingGuard, V30_1_GUARD_POLICY } from "../_shared/v30_1-routing-guard.ts";
import { validateDepartmentCoverageServer, validateSindhCoordinatesServer } from "../_shared/sindh-geo.ts";

const classifier = model as unknown as V11ModelArtifact;
// A 200-word complaint does not justify unbounded request bodies. This also
// caps optional clarification answers and all other caller-controlled fields.
const MAX_JSON_BYTES = 16 * 1024;
const MAX_PHOTO_BYTES = 1024 * 1024;
const MAX_REQUEST_BYTES = MAX_JSON_BYTES + MAX_PHOTO_BYTES + 8192;
const EVIDENCE_BUCKET = "complaint-evidence-private";
function acceptedPhoto(bytes: Uint8Array, mime: string): boolean {
  if (!bytes.length || bytes.length > MAX_PHOTO_BYTES) return false;
  if (mime === "image/jpeg") return bytes.length > 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 && bytes[bytes.length-2] === 255 && bytes[bytes.length-1] === 217;
  if (mime === "image/png") return bytes.length > 20 && [137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b);
  if (mime === "image/webp") return bytes.length > 12 && String.fromCharCode(...bytes.slice(0,4)) === "RIFF" && String.fromCharCode(...bytes.slice(8,12)) === "WEBP";
  return false;
}
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

function generateClaimCode(): string {
  const chars = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  let str = "";
  for (let i = 0; i < 12; i++) {
    str += chars[bytes[i] % chars.length];
  }
  return `CLM-${str.slice(0, 4)}-${str.slice(4, 8)}-${str.slice(8, 12)}`;
}

function generateGuestTrackingNumber(): { raw: string; formatted: string } {
  const bytes = new Uint8Array(48);
  crypto.getRandomValues(bytes);
  let digits = "";
  for (let i = 0; i < bytes.length && digits.length < 24; i++) {
    if (bytes[i] < 250) {
      digits += (bytes[i] % 10).toString();
    }
  }
  while (digits.length < 24) {
    const extra = new Uint8Array(16);
    crypto.getRandomValues(extra);
    for (let i = 0; i < extra.length && digits.length < 24; i++) {
      if (extra[i] < 250) {
        digits += (extra[i] % 10).toString();
      }
    }
  }
  const formatted = `${digits.slice(0, 4)} ${digits.slice(4, 8)} ${digits.slice(8, 12)} ${digits.slice(12, 16)} ${digits.slice(16, 20)} ${digits.slice(20, 24)}`;
  return { raw: digits, formatted };
}

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function parseBoundedSubmission(req: Request): Promise<{ input?: unknown; photo?: File; tooLarge?: boolean; invalid?: boolean }> {
  const declaredLength = req.headers.get("content-length");
  if (declaredLength !== null && Number(declaredLength) > MAX_REQUEST_BYTES) return { tooLarge: true };
  if (!req.body) return { invalid: true };

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_REQUEST_BYTES) {
        await reader.cancel();
        return { tooLarge: true };
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const contentType = req.headers.get("content-type") || "";
    if (!contentType.toLowerCase().startsWith("multipart/form-data;")) return { invalid: true };
    const form = await new Request("http://localhost", { method: "POST", headers: { "content-type": contentType }, body: bytes }).formData();
    const payload = form.get("payload");
    const photo = form.get("photo");
    if (typeof payload !== "string" || new TextEncoder().encode(payload).length > MAX_JSON_BYTES || !(photo instanceof File)) return { invalid: true };
    return { input: JSON.parse(payload), photo };
  } catch {
    return { invalid: true };
  } finally {
    reader.releaseLock();
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  // Fixed synthetic health probe: no citizen data, credentials, or persistence.
  if (req.method === "GET" && new URL(req.url).searchParams.get("model_health")==="final20k") {
    try { const result=await final20kHealth();return json(result,result.ok?200:503); }
    catch { return json({ok:false,modelSha:FINAL20K_SHA,mode:FINAL20K_POLICY},503); }
  }
  if (req.method === "GET" && new URL(req.url).searchParams.get("model_health")==="v6") { const h=v6Health();return json(h,h.ok?200:503); }
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

    // Check optional authenticated user session
    let citizenId: string | null = null;
    const authorization = req.headers.get("Authorization");
    const token = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
    if (authorization !== null && !token) return json({ error: "Invalid authentication.", code: "INVALID_SESSION" }, 401);
    if (token && token !== Deno.env.get("SUPABASE_ANON_KEY")) {
      const { data: identity, error: identityError } = await admin.auth.getUser(token);
      if (identityError || !identity?.user) return json({ error: "Please sign in again.", code: "INVALID_SESSION" }, 401);
      const { data: profile, error: profileError } = await admin.from("profiles")
        .select("role").eq("id", identity.user.id).maybeSingle();
      if (profileError || profile?.role !== "citizen") {
        return json({ error: "A citizen account is required to submit a complaint.", code: "CITIZEN_ACCOUNT_REQUIRED" }, 403);
      }
      citizenId = identity.user.id;
    }

    // Reserve an atomic quota in Postgres BEFORE costly classifier work.
    // No JS-isolate Map: every Edge instance shares the same counters. Client
    // IP headers are imperfect identity signals, so the DB also enforces
    // global per-minute/day caps to contain spoofing and resource exhaustion.
    const clientIp = (req.headers.get("cf-connecting-ip")
      || req.headers.get("x-real-ip")
      || req.headers.get("x-forwarded-for")?.split(",")[0]
      || "unknown-client").trim().slice(0, 128);
    const clientHash = await sha256Hex(`${serviceKey}:${clientIp}`);
    const { data: quotaGranted, error: quotaError } = await admin.rpc("reserve_complaint_intake_quota", {
      p_client_hash: clientHash,
      p_is_authenticated: citizenId !== null,
    });
    if (quotaError || typeof quotaGranted !== "boolean") {
      console.error("Complaint rate limit service unavailable", quotaError?.code ?? "unexpected response");
      return json({ error: "Submission service is temporarily unavailable.", code: "INTAKE_QUOTA_UNAVAILABLE" }, 503);
    }
    if (!quotaGranted) {
      return new Response(JSON.stringify({
        error: "Too many complaint submissions. Please wait before trying again.",
        code: "RATE_LIMITED",
      }), {
        status: 429,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
          "Retry-After": "60",
        },
      });
    }

    const parsed = await parseBoundedSubmission(req);
    if (parsed.tooLarge) {
      return json({ error: "Complaint request is too large.", code: "PAYLOAD_TOO_LARGE" }, 413);
    }
    if (parsed.invalid || !parsed.input || typeof parsed.input !== "object" || Array.isArray(parsed.input)) {
      return json({ error: "Invalid complaint payload.", code: "INVALID_COMPLAINT_PAYLOAD" }, 400);
    }

    if (!parsed.photo || parsed.photo.size > MAX_PHOTO_BYTES) return json({error:"An issue photograph up to 1 MB is required.",code:"PHOTO_REQUIRED"},400);
    const photo = parsed.photo;
    const photoBytes = new Uint8Array(await photo.arrayBuffer());
    if (!acceptedPhoto(photoBytes,photo.type)) return json({error:"Capture a supported JPEG, PNG or WebP photograph.",code:"PHOTO_REQUIRED"},400);

    // Bot / spam honeypot rejection
    const rawInput = parsed.input as Record<string, unknown>;
    if (
      ("website" in rawInput && Boolean(rawInput.website)) ||
      ("hp_bot_field" in rawInput && Boolean(rawInput.hp_bot_field))
    ) {
      return json({ error: "Automated submission rejected.", code: "BOT_DETECTED" }, 400);
    }
    const input = parsed.input as {
      description: string;
      incidentDistrict: string;
      incidentLocality: string;
      incidentPublicLocation: string;
      citizenName: string;
      citizenPhone: string;
      citizenEmail?: string;
      residentialAddress: string;
      incidentLatitude?: number;
      incidentLongitude?: number;
      clarificationAnswer?: ClarificationAnswer;
    };
    if (!input || typeof input.description !== "string") {
      return json({ error: "Invalid complaint payload.", code: "INVALID_COMPLAINT_PAYLOAD" }, 400);
    }
    const requiredTextFields = [
      input.incidentDistrict, input.incidentLocality, input.incidentPublicLocation,
      input.citizenName, input.citizenPhone, input.residentialAddress,
    ];
    const words = input.description.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0 || words.length > 200 || input.description.length > 6000 ||
      requiredTextFields.some((value) => typeof value !== "string" || !value.trim() || value.length > 240) ||
      (input.citizenEmail !== undefined && (typeof input.citizenEmail !== "string" || input.citizenEmail.length > 254))) {
      return json({ error: "Please complete all required complaint fields (200 words max).", code: "INVALID_COMPLAINT_PAYLOAD" }, 400);
    }
    // Mandatory Sindh GeoJSON Point-in-Polygon boundary check before classifier/DB/uploads.
    // Supersedes legacy optional INVALID_INCIDENT_PIN bbox check.
    const geoCheck = validateSindhCoordinatesServer(input.incidentLatitude, input.incidentLongitude);
    if (!geoCheck.eligible) {
      return json({
        error: geoCheck.error || "Please choose a valid point within Sindh.",
        code: geoCheck.code,
        legacyCode: geoCheck.code === "OUTSIDE_SINDH" ? "INVALID_INCIDENT_PIN" : geoCheck.code,
      }, geoCheck.status);
    }

    // Generate cryptographic private claim code and 24-digit tracking number for guest submissions
    let claimCode: string | undefined;
    let claimCodeHash: string | null = null;
    let guestTrackingNumber: string | undefined;
    let guestTrackingHash: string | null = null;
    if (!citizenId) {
      claimCode = generateClaimCode();
      claimCodeHash = await sha256Hex(claimCode);

      const tracking = generateGuestTrackingNumber();
      guestTrackingNumber = tracking.formatted;
      guestTrackingHash = await sha256Hex(tracking.raw);
    }

    // Server-Side Authoritative V11 Classification & Clarification
    let understanding: UnderstandingResult;
    if (input.clarificationAnswer) {
      understanding = resolveComplaintClarification(
        input.description,
        input.clarificationAnswer as ClarificationAnswer,
        classifier
      );
    } else {
      understanding = assessComplaintDraft(input.description, classifier);
    }

    if (understanding.state === "invalid") {
      return json({
        error: understanding.reason === "WORD_LIMIT"
          ? "Complaint must contain 200 words or fewer."
          : "Complaint description cannot be empty.",
        code: "INVALID_COMPLAINT_PAYLOAD",
      }, 400);
    }

    let prediction: V11RelationAwareResult;
    let needsReview = false;
    let reviewReason: string | null = null;
    let departments: DepartmentId[] = [];

    if (understanding.state === "ready") {
      prediction = understanding.prediction;
      departments = [...understanding.departments];
      needsReview = prediction.needsReview;
      reviewReason = prediction.reviewReason ?? null;
    } else if (understanding.state === "ask") {
      // Citizen submitted without answering clarification
      prediction = understanding.prediction;
      departments = [...prediction.departments];
      needsReview = true;
      reviewReason = "UNRESOLVED_AMBIGUITY";
    } else {
      // understanding.state === 'review'
      prediction = understanding.prediction;
      departments = [...prediction.departments];
      needsReview = true;
      reviewReason = understanding.reason ?? prediction.reviewReason ?? "REQUIRES_ADMIN_REVIEW";
    }

    if (departments.length === 0) {
      needsReview = true;
      if (!reviewReason) {
        reviewReason = "NO_DEPARTMENT_MET_THRESHOLD";
      }
    }

    // Retain original predictions for auditing, but never automatically route an
    // additional lexical signal. A possible third domain requires clearinghouse review.
    const clarification = input.clarificationAnswer;
    const details = clarification && typeof clarification === 'object' && clarification.draftText === input.description &&
      "details" in clarification && typeof clarification.details === "string" ? clarification.details : undefined;
    const guard = applyV30_1RoutingGuard(input.description, departments, details);
    let reviewCandidates: DepartmentId[] = [...(guard.hold ? guard.reviewCandidates : departments)];
    if (guard.hold) {
      needsReview = true;
      reviewReason = guard.reason;
      departments = [];
    }

    // Neural candidate is live as a second, conservative routing opinion.
    // Existing clarification, lexical guard, privacy, geography and database
    // safeguards remain authoritative. Never release an existing hold.
    let neuralStatus: "agree"|"disagreement"|"candidate_review"|"legacy_review"|"unavailable" = "unavailable";
    let neuralDepartments: DepartmentId[] = [];
    let neuralNeedsReview = true;
    try {
      await initializeFinal20K();
      const neural=classifyFinal20K(input.description);
      if (!Array.isArray(neural.predicted) || neural.predicted.length>6 ||
        new Set(neural.predicted).size!==neural.predicted.length ||
        neural.predicted.some(d=>!FINAL20K_DEPTS.has(d)) ||
        typeof neural.review!=="boolean") throw new Error("Invalid candidate result");
      neuralDepartments=neural.predicted as DepartmentId[];
      neuralNeedsReview=neural.review || neuralDepartments.length===0 || neuralDepartments.length>2;
      const same=departments.length===neuralDepartments.length &&
        departments.every(d=>neuralDepartments.includes(d));
      if (needsReview || guard.hold || understanding.state!=="ready") neuralStatus="legacy_review";
      else if (neuralNeedsReview) neuralStatus="candidate_review";
      else if (!same) neuralStatus="disagreement";
      else neuralStatus="agree";
    } catch {
      // No text or exception details are logged. A model outage cannot cause
      // a complaint submission to be lost or a new automatic assignment.
      neuralStatus="unavailable";
    }
    if (neuralStatus!=="agree" || departments.length===0 || departments.length>2 || new Set(departments).size!==departments.length) {
      // Keep legacy reason if it already required review. Suggestions are
      // bounded IDs only, never raw text, and do not create work assignments.
      if (!needsReview) reviewReason="ROUTING_REVIEW_REQUIRED";
      needsReview=true;
      if (prediction.reviewReason!=="OUT_OF_SCOPE") {
        reviewCandidates=[...new Set([...reviewCandidates,...neuralDepartments])].filter(d=>FINAL20K_DEPTS.has(d));
      }
      departments=[];
    }

    // V6 is a third conservative opinion, not an authority to create assignments.
    const v6 = applyV6Gate(input.description, departments, needsReview);
    if (v6.hold) {
      if (!needsReview) reviewReason = "ROUTING_REVIEW_REQUIRED";
      needsReview = true;
      departments = [];
    }
    
    // Separate check: Sindh eligibility passed; now check per-department service coverage rules
    const serviceCoverage = validateDepartmentCoverageServer(
      Number(input.incidentLatitude),
      Number(input.incidentLongitude),
      departments,
    );
    if (!serviceCoverage.eligible) {
      return json({
        error: serviceCoverage.error || "Selected Sindh location is outside the matched municipal service coverage.",
        code: serviceCoverage.code,
      }, serviceCoverage.status);
    }

    const primaryDept = departments[0] ?? null;
    const probValues = Object.values(prediction.probabilities || {});
    const maxProb = probValues.length > 0 ? Math.max(...probValues) : 0;
    const isMultiLabel = reviewCandidates.length > 1;
    const hasHazard = checkHazard(input.description);

    const issues = reviewCandidates.map((dept, idx) => ({
      id: `iss-${dept}-${idx + 1}`,
      departmentId: dept,
      confidence: prediction.probabilities[dept] ?? 0,
      status: needsReview ? "under_review" : "assigned",
    }));

    const privacy = processComplaintPrivacy(input.description, {
      citizenName: input.citizenName,
      citizenPhone: input.citizenPhone,
      citizenEmail: input.citizenEmail,
      residentialAddress: input.residentialAddress,
      incidentDistrict: input.incidentDistrict,
      incidentLocality: input.incidentLocality,
      incidentPublicLocation: input.incidentPublicLocation,
      departmentId: primaryDept,
    });

    // Hold a privacy-uncertain case before department assignment. A nonempty
    // safe placeholder also prevents the historical RPC fallback to raw text.
    const privacyHold = privacy.flags.uncertainRedaction || !privacy.sanitizedDescription.trim();
    if (privacyHold) {
      needsReview = true;
      reviewReason = "PRIVACY_REVIEW_REQUIRED";
      for (const issue of issues) issue.status = "under_review";
    }
    const safeDescription = privacyHold ? "Complaint pending privacy review." : privacy.sanitizedDescription;
    const safeHeading = privacyHold ? "Complaint pending privacy review" : privacy.generatedHeading;
    const safeSummary = privacyHold ? safeDescription : privacy.factualSummary;

    // Embed rich multi-department routing metadata into redaction_flags
    const multiDepartmentMetadata = {
      is_multilabel: isMultiLabel,
      departments: reviewCandidates,
      classifier_departments: guard.selectedDepartments,
      routing_guard: V30_1_GUARD_POLICY,
      routing_guard_reason: guard.reason,
      has_hazard: hasHazard,
      issues,
      review_reason: reviewReason,
      model_version: prediction.modelVersion,
      decision_policy: prediction.decisionPolicy,
      final20k_model_sha: FINAL20K_SHA,
      final20k_policy: FINAL20K_POLICY,
      final20k_status: neuralStatus,
      final20k_suggested_departments: neuralDepartments,
      final20k_needs_review: neuralNeedsReview,
      v6_policy: V6_POLICY,
      v6_source: V6_SOURCE,
      v6_status: v6.status,
      v6_suggested_departments: v6.suggested,
      v6_reason: v6.reason,
      // No classifier notes or raw evidence spans in shared metadata.
      clarification_state: understanding.state,
      clarification_answered: Boolean(input.clarificationAnswer),
    };

    const combinedRedactionFlags = {
      ...(privacy.flags || {}),
      multi_department_routing: multiDepartmentMetadata,
    };

    const ext = photo.type === "image/jpeg" ? "jpg" : photo.type === "image/png" ? "png" : "webp";
    const photoPath = `intake/${crypto.randomUUID()}.${ext}`;
    const {error:uploadError} = await admin.storage.from(EVIDENCE_BUCKET).upload(photoPath,photoBytes,{contentType:photo.type,upsert:false,cacheControl:"300"});
    if (uploadError) return json({error:"Photo could not be saved. Please retry.",code:"PHOTO_UPLOAD_FAILED"},503);

    const { data, error } = await admin.rpc("v23_submit_citizen_with_evidence", {
      p_path: photoPath,
      p_mime: photo.type,
      p_bytes: photoBytes.length,
      p_lat: input.incidentLatitude,
      p_lng: input.incidentLongitude,
      p_input: {
      p_citizen_id: citizenId,
      p_title: safeHeading,
      p_description: input.description, // Raw description stored in private table only
      p_sanitized_description: safeDescription,
      p_generated_heading: safeHeading,
      p_factual_summary: safeSummary,
      p_redaction_flags: combinedRedactionFlags,
      p_redaction_needs_review: privacyHold || privacy.flags.safetyHazard,
      p_incident_district: input.incidentDistrict,
      p_incident_locality: input.incidentLocality,
      p_incident_public_location: input.incidentPublicLocation,
      p_citizen_name: input.citizenName,
      p_citizen_phone: input.citizenPhone,
      p_citizen_email: input.citizenEmail ?? "",
      p_residential_address: input.residentialAddress,
      p_predicted_department_id: primaryDept,
      p_prediction_confidence: maxProb,
      p_needs_review: needsReview,
      // Public callers must never decide whether a persisted civic case is
      // hidden as a demonstration record.
      p_is_demonstration: false,
      p_claim_code_hash: claimCodeHash,
      p_guest_tracking_hash: guestTrackingHash,
      },
    });
    if (error) {
      // Only delete an unreferenced upload after a confirmed SQL failure. On an ambiguous
      // network failure, retain the private object for later reconciliation.
      if (/^[0-9A-Z]{5}$/.test(error.code || "")) {
        const {data:linked,error:lookupError}=await admin.from("complaint_evidence").select("complaint_id").eq("storage_path",photoPath).maybeSingle();
        if (!lookupError && !linked) await admin.storage.from(EVIDENCE_BUCKET).remove([photoPath]);
      }
      console.error("Complaint submission RPC failed", error.code);
      return json({ error: "Submission service is temporarily unavailable.", code: "SUBMISSION_UNAVAILABLE" }, 500);
    }
    return json({
      ...data,
      incident_location_saved: data?.incident_location_saved === true,
      photo_attached: data?.photo_attached === true,
      prediction: {
        departmentId: primaryDept,
        departments: guard.hold || data?.needs_review ? [] : departments,
        reviewCandidates,
        routingGuard: V30_1_GUARD_POLICY,
        confidence: maxProb,
        probabilities: prediction.probabilities,
        isMultiLabel,
        hasHazard,
        needsReview: needsReview || Boolean(data?.needs_review),
        reviewReason: reviewReason ?? (data?.needs_review ? "ROUTING_REVIEW_REQUIRED" : null),
        issues,
        modelVersion: prediction.modelVersion,
        decisionPolicy: prediction.decisionPolicy,
        candidateModelVersion: "final20k-stage2",
        candidateModelSha: FINAL20K_SHA,
        candidatePolicy: FINAL20K_POLICY,
        candidateStatus: neuralStatus,
        clarificationState: understanding.state,
      },
      privacy: {
        heading: safeHeading,
        summary: safeSummary,
        sanitizedDescription: safeDescription,
        flags: privacy.flags,
      },
      claim_code: claimCode,
      guest_tracking_number: guestTrackingNumber,
    });
  } catch (error) {
    console.error("Unexpected complaint submission failure", error);
    return json({ error: "Submission service is temporarily unavailable.", code: "SUBMISSION_UNAVAILABLE" }, 500);
  }
});
