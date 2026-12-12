V57 staff authentication latency release

Scope:
- One service-only credential-preparation RPC replaces two sequential quota and identity RPCs.
- Existing V56 network/global quotas, V24 identifier quota, V25 shared-account quota, generic unknown-account behavior, Supabase password verification and Turnstile remain.
- One authenticated identity RPC replaces separate live-session, profile, membership and role calls. The provider-confirmed Auth user check remains.
- The PostgREST-facing identity function remains SECURITY INVOKER; its SECURITY DEFINER implementation lives in the non-exposed app_auth_private schema.
- No authorization caching, weakened AAL2, session rotation changes, revocation bypass, RLS changes or credential changes.

Rollout:
1. Apply the canonical operations in order: v57_single_roundtrip_staff_auth.sql, v57b_staff_identity_invoker_wrapper.sql, then v57c_dedicated_identity_schema.sql. Do not move these operations into supabase/migrations; this repository releases these database changes through its operations sequence.
2. Run scripts/verify-staff-management-sql.sh and the V57 local Supabase integration regression. Quota, session and membership test mutations are rolled back; any preamble identities exist only in disposable test databases.
3. Deploy the updated staff-credential-exchange Edge Function with its existing verify_jwt=false setting.
4. Merge the app PR and verify the Cloudflare production deployment commit.
5. Compare production request counts and stage timings before claiming a measured improvement.

Rollback:
- Restore the prior staff-credential-exchange Edge Function source.
- Revert the app commit to the prior provider code.
- Leave the additive V57 functions in place but unused; V56/V24 functions remain available.
