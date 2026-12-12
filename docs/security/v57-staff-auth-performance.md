V57 staff authentication latency release

Scope:
- One service-only credential-preparation RPC replaces two sequential quota and identity RPCs.
- Existing V56 network/global quotas, V24 identifier quota, V25 shared-account quota, generic unknown-account behavior, Supabase password verification and Turnstile remain.
- One authenticated identity RPC replaces separate live-session, profile, membership and role calls. The provider-confirmed Auth user check remains.
- No authorization caching, weakened AAL2, session rotation changes, revocation bypass, RLS changes or credential changes.

Rollout:
1. Apply additive V57 migration; old V56/V24 RPCs remain available.
2. Run the V57 SQL regression file in a transaction; all fixture changes roll back.
3. Deploy updated staff-credential-exchange Edge Function.
4. Merge app PR and verify Cloudflare production commit.
5. Compare production request counts and stage timings before claiming improvement.

Rollback:
- Restore prior staff-credential-exchange Edge Function source.
- Revert the app commit to prior provider code.
- Leave additive V57 RPCs in place; old V56/V24 functions remain usable.
