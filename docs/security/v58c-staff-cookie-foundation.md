# V58C staff secure session foundation (not activated)

This branch introduces a separate staff-only D1 schema, role/department-bound opaque HttpOnly cookies, encrypted upstream tokens, refresh leases, MFA cookie rotation, expiry and revocation. Officers remain password-only; head/admin data access requires provider-verified AAL2.

The core expects a trusted server-side StaffProvider and must not be connected to browser requests until provider role/session validation, login/MFA endpoints, data proxy, portal client adaptation, cross-tab policy, and genuine browser integration are implemented and tested. The internal authorize method returns an access token only for server-to-server requests; never serialize it.

Provider-level CAPTCHA is a separate Auth configuration change. Do not activate until all citizen, staff and recovery paths forward a valid provider challenge. The currently connected Supabase tool has no Auth configuration operation. Never use the live Supabase project for load or synthetic fixture tests.
