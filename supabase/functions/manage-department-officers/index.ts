import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_MUTATIONS = 20;
const recentMutations = new Map<string, number[]>();

function isRateLimited(actorId: string): boolean {
  const now = Date.now();
  const kept = (recentMutations.get(actorId) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (kept.length >= RATE_MAX_MUTATIONS) {
    recentMutations.set(actorId, kept);
    return true;
  }
  kept.push(now);
  recentMutations.set(actorId, kept);
  return false;
}

function decodeClaims(jwt: string): { aal?: string } {
  try {
    const part = jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(part));
  } catch {
    return {};
  }
}

/** Cryptographically random, high-entropy 18-character permanent access key. Never stored in plaintext. */
function generateAccessKey(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%*-_";
  const all = upper + lower + digits + symbols;
  const pick = (pool: string) => {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return pool[arr[0] % pool.length];
  };
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < 18) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    const j = arr[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

function normalizeEmployeeId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
  if (cleaned.length < 2 || cleaned.length > 40) return null;
  return cleaned;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const authHeader = request.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return json({ error: "Authentication required." }, 401);
  }
  const jwt = authHeader.slice(7).trim();

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceRoleKey) {
    return json({ error: "Server configuration error." }, 500);
  }

  const callerClient = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: callerData, error: callerErr } = await callerClient.auth.getUser();
  if (callerErr || !callerData.user) {
    return json({ error: "Invalid session." }, 401);
  }
  if (decodeClaims(jwt).aal !== "aal2") {
    return json({ error: "Authenticator MFA verification (AAL2) required." }, 403);
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Valid JSON payload required." }, 400);
  }

  const action = typeof body.action === "string" ? body.action.trim() : "";
  const admin = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (isRateLimited(callerData.user.id)) {
    return json({ error: "Too many credential requests. Wait a minute before retrying." }, 429);
  }

  // All remaining actions strictly require an active Department Head managing ONLY their own department officers.
  const departmentId = typeof body.departmentId === "string" ? body.departmentId.trim() : "";
  if (!departmentId) {
    return json({ error: "Department identifier required." }, 400);
  }

  const { data: callerMembership } = await admin
    .from("department_memberships")
    .select("id, staff_role, status, department_id")
    .eq("user_id", callerData.user.id)
    .eq("department_id", departmentId)
    .eq("status", "active")
    .maybeSingle();

  if (!callerMembership || callerMembership.staff_role !== "head") {
    return json({ error: "Active Department Head authorization within your own department is required." }, 403);
  }

  if (action === "create_officer") {
    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const employeeId = normalizeEmployeeId(body.employeeId);
    if (fullName.length < 2 || fullName.length > 100 || !employeeId) {
      return json({ error: "Provide a full name (2-100 chars) and valid Employee ID (letters, numbers, hyphens)." }, 400);
    }

    // Support genuine deliverable email input from HOD
    const rawContactEmail = typeof body.contactEmail === "string" ? body.contactEmail : typeof body.email === "string" ? body.email : "";
    const cleanContactEmail = rawContactEmail.trim().toLowerCase();
    const hasValidContactEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanContactEmail);

    const staffUsername = `${departmentId}-${employeeId}`;
    if (!hasValidContactEmail) return json({error:"A deliverable officer email is required."},400);
    const officerAuthEmail = cleanContactEmail;

    // Enforce uniqueness in department before creating Auth account
    const { data: existingEmp } = await admin
      .from("department_memberships")
      .select("id")
      .eq("department_id", departmentId)
      .ilike("employee_id", employeeId)
      .maybeSingle();

    if (existingEmp) {
      return json({ error: `Employee ID '${employeeId}' is already registered in this department.` }, 409);
    }

    const tempKey = generateAccessKey();
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: officerAuthEmail,
      password: tempKey,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        role: "department_staff",
        employee_id: employeeId,
      },
    });

    if (createErr || !created.user) {
      return json({ error: createErr?.message || "Unable to provision officer Auth identity." }, 409);
    }

    const newUserId = created.user.id;
    const rollbackAuth = async () => {
      try {
        await admin.auth.admin.deleteUser(newUserId);
      } catch {
        // Leave cleanup signal cleanly via 500 error if deletion also fails
      }
    };

    const { error: profErr } = await admin.from("profiles").upsert({
      id: newUserId,
      full_name: fullName,
      email: officerAuthEmail,
      role: "department_staff",
    }, { onConflict: "id" });
    if (profErr) {
      await rollbackAuth();
      return json({ error: "Profile provisioning failed; partial auth record rolled back cleanly." }, 500);
    }

    const { error: memInsertErr } = await admin.from("department_memberships").insert({
      user_id: newUserId,
      department_id: departmentId,
      status: "active",
      staff_role: "officer",
      employee_id: employeeId,
      staff_username: staffUsername,
      must_change_password: false,
      requires_officer_onboarding: false,
      approved_by: callerData.user.id,
      approved_at: new Date().toISOString(),
    });
    if (memInsertErr) {
      await admin.from("profiles").delete().eq("id", newUserId);
      await rollbackAuth();
      return json({ error: "Membership provisioning failed; officer creation rolled back safely." }, 500);
    }

    // Upsert officer details with contact email and masking
    const phone = typeof body.phone === "string" ? body.phone.trim() : null;
    const {error: detailsError} = await admin.from("officer_profile_details").upsert({
      user_id: newUserId,
      department_id: departmentId,
      full_name: fullName,
      employee_id: employeeId,
      contact_email: hasValidContactEmail ? cleanContactEmail : null,
      official_email: officerAuthEmail,
      phone_masked: phone ? `${phone.slice(0, 4)}***${phone.slice(-3)}` : null,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });
    if(detailsError){ await admin.from("department_memberships").delete().eq("user_id",newUserId); await admin.from("profiles").delete().eq("id",newUserId); await rollbackAuth(); return json({error:"Officer profile provisioning failed."},500); }

    await admin.from("access_audit_log").insert({
      action: "head_provisioned_officer",
      target_user_id: newUserId,
      target_email: officerAuthEmail,
      department_id: departmentId,
      actor_id: callerData.user.id,
      details: { employee_id: employeeId, staff_username: staffUsername, staff_role: "officer" },
    });

    const escrow = await admin.rpc("v36_store_issued_officer_key",{p_department:departmentId,p_target:newUserId,p_key:tempKey});
    const recoverable = !escrow.error && escrow.data===true;
    return json({
      success: true,
      officerUserId: newUserId,
      employeeId,
      staffUsername,
      contactEmail: hasValidContactEmail ? cleanContactEmail : null,
      temporaryAccessKey: tempKey,
      recoverable,
      mustChangePassword: false,
    }, 201);
  }

  // Remaining actions operate on an existing officer within caller's own department
  const targetUserId = typeof body.targetUserId === "string" ? body.targetUserId.trim() : "";
  if (!targetUserId) return json({ error: "Target officer user ID required." }, 400);

  const { data: targetMem, error: targetErr } = await admin
    .from("department_memberships")
    .select("id, user_id, department_id, staff_role, status, employee_id, staff_username")
    .eq("user_id", targetUserId)
    .eq("department_id", departmentId)
    .maybeSingle();

  if (targetErr || !targetMem) {
    return json({ error: "Target officer membership not found in your department." }, 404);
  }
  if (targetMem.staff_role !== "officer") {
    return json({ error: "Heads can only manage field officers, never heads or administrators." }, 403);
  }
  if (targetMem.status === "revoked") {
    return json({ error: "Permanently revoked accounts require administrator restoration." }, 403);
  }

  const { data: targetProf } = await admin
    .from("profiles")
    .select("email, role")
    .eq("id", targetUserId)
    .maybeSingle();

  if (targetProf?.role === "main_admin") {
    return json({ error: "Administrators cannot be modified by department heads." }, 403);
  }

  if (action === "show_staff_credentials") {
    const result = await callerClient.rpc("v36_show_staff_credentials",{p_department:departmentId,p_target:targetUserId});
    if (result.error || result.data?.success!==true) return json({error:"Fresh HOD authenticator verification and department authorization required."},403);
    return json(result.data);
  }

  if (action === "reset_credentials") {
    const stepup = await callerClient.rpc("v31_assert_credential_stepup",{p_department:departmentId});
    if(stepup.error || stepup.data!==true) return json({error:"Fresh authenticator MFA verification required."},403);
    const newTempKey = generateAccessKey();
    // Fail closed during rotation; invalidate prior sessions using the DB reset timestamp.
    const {error: lockError} = await admin.from("department_memberships").update({
      must_change_password: true, credential_reset_at: new Date().toISOString(), updated_at: new Date().toISOString()
    }).eq("id",targetMem.id);
    if(lockError) return json({error:"Credential rotation could not be started."},500);
    const { error: pwErr } = await admin.auth.admin.updateUserById(targetUserId, { password: newTempKey });
    if (pwErr) return json({ error: "Credential rotation failed. Retry from the HOD portal; officer access is temporarily blocked." }, 500);
    await admin.rpc("v31_forget_officer_key",{p_department:departmentId,p_target:targetUserId});
    const {error: rotationFlagError} = await admin.from("department_memberships").update({
      must_change_password: false, requires_officer_onboarding: false,
      credential_reset_at: new Date().toISOString(), updated_at: new Date().toISOString()
    }).eq("id", targetMem.id);
    if(rotationFlagError) return json({error:"Credential rotation requires administrator recovery."},500);
    const escrow = await admin.rpc("v36_store_issued_officer_key",{p_department:departmentId,p_target:targetUserId,p_key:newTempKey});
    const recoverable = !escrow.error && escrow.data===true;

    await admin.from("access_audit_log").insert({
      action: "officer_credentials_reset",
      target_user_id: targetUserId,
      target_email: targetProf?.email || "officer@awaaz-e-awam.org",
      department_id: departmentId,
      actor_id: callerData.user.id,
      details: { employee_id: targetMem.employee_id },
    });

    return json({
      success: true,
      officerUserId: targetUserId,
      temporaryAccessKey: newTempKey,
      recoverable,
      mustChangePassword: false,
    }, 200);
  }

  if (action === "suspend_officer") {
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    if (reason.length < 8) {
      return json({ error: "Suspension reason must be at least 8 characters." }, 400);
    }

    await admin
      .from("department_memberships")
      .update({
        status: "suspended",
        suspended_by: callerData.user.id,
        suspended_at: new Date().toISOString(),
        suspension_reason: reason.slice(0, 500),
        updated_at: new Date().toISOString(),
      })
      .eq("id", targetMem.id);

    try {
      await admin.auth.admin.signOut(targetUserId, "global");
    } catch {
      // RLS immediately blocks active JWTs as well
    }

    // Preserve active work orders without dropping them; log reassignment advisory on each active order
    const { data: openOrders } = await admin
      .from("department_work_orders")
      .select("id")
      .eq("department_id", departmentId)
      .eq("officer_id", targetUserId)
      .neq("status", "verified");

    if (Array.isArray(openOrders) && openOrders.length > 0) {
      await admin.from("department_work_events").insert(
        openOrders.map((o: { id: string }) => ({
          order_id: o.id,
          actor_id: callerData.user.id,
          event_type: "officer_suspended_notice",
          detail: "Assigned officer was suspended; reassign order to an active officer.",
        }))
      );
    }

    await admin.from("access_audit_log").insert({
      action: "officer_suspended",
      target_user_id: targetUserId,
      target_email: targetProf?.email || "officer@awaaz-e-awam.org",
      department_id: departmentId,
      actor_id: callerData.user.id,
      details: { reason: reason.slice(0, 500), activeOrdersCount: openOrders?.length || 0 },
    });

    return json({
      success: true,
      officerUserId: targetUserId,
      status: "suspended",
      openOrdersPreserved: openOrders?.length || 0,
    }, 200);
  }

  if (action === "reactivate_officer") {
    await admin
      .from("department_memberships")
      .update({
        status: "active",
        suspended_by: null,
        suspended_at: null,
        suspension_reason: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", targetMem.id);

    await admin.from("access_audit_log").insert({
      action: "officer_reactivated",
      target_user_id: targetUserId,
      target_email: targetProf?.email || "officer@awaaz-e-awam.org",
      department_id: departmentId,
      actor_id: callerData.user.id,
      details: { employee_id: targetMem.employee_id },
    });

    return json({ success: true, officerUserId: targetUserId, status: "active" }, 200);
  }

  return json({ error: "Unsupported action." }, 400);
});
