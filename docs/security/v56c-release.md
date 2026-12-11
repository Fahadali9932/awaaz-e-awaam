# V56C release

- Current production only: legacy routing review delegates to V43, revoked sessions are rejected by sensitive RLS policies and citizen owner RPCs, service-only Edge quotas cap three endpoints, aggregate telemetry requires admin/service authorization.
- Runtime diagnostic retirement is limited to separately named evaluation/runtime functions; never replace submit-classified-complaint.
- Network headers are untrusted hints. Global quotas limit spoofing; no raw IP, passwords or tracking receipts are written to quota tables.
- This is not an HttpOnly cookie migration. Browser Supabase auth remains in use. The gateway must replace direct auth and data access, MFA, refresh and password reset, with same-origin CSRF and server-side revocation. Do not enable a partial gateway.
- No automatic deletion of citizen records or password rotations.
