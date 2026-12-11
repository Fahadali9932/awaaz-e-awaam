# V58C staff secure session foundation (not activated)

This branch introduces a separate staff-only D1 schema, role/department-bound opaque HttpOnly cookies, encrypted upstream tokens, refresh leases, MFA cookie rotation, expiry and revocation. Officers remain password-only; head/admin data access requires provider-verified AAL2.

The core expects a trusted server-side StaffProvider and must not be connected to browser requests until provider role/session validation, login/MFA endpoints, data proxy, portal client adaptation, cross-tab policy, and genuine browser integration are implemented and tested. The internal authorize method returns an access token only for server-to-server requests; never serialize it.

Provider-level CAPTCHA is a separate Auth configuration change. Do not activate until all citizen, staff and recovery paths forward a valid provider challenge. The currently connected Supabase tool has no Auth configuration operation. Never use the live Supabase project for load or synthetic fixture tests.

The disabled staff Pages endpoint now includes a server-only Supabase provider adapter, password-only officer login, live-session/role/department checks, admin and head TOTP, rate limits, exact-origin checks, tab-namespaced cookies and password screening. The frontend and data proxy are not yet wired; do not enable STAFF_SESSIONS_ENABLED until they are verified.

## Integration and release gates

The browser client, HOD/officer/admin login pages, server-side MFA adapter, and data proxy are now implemented behind matching server/client feature flags. Staff accounts remain invitation-only; the obsolete public access-request form no longer creates browser-authenticated accounts when cookie mode is enabled. Department live updates use the existing polling fallback rather than exposing upstream JWTs to WebSocket code. Old staff token storage is cleared on app load; staff must sign in again following cutover. Existing credentials remain unchanged.

Local testing uses real Supabase Auth and MFA with synthetic roles plus an SQLite D1 adapter. The external Turnstile response and staff username resolution are mocked only in the local fixture. Preview verifies actual deployed anonymous and CSRF boundaries and login rendering without provider token storage. Do not describe these as real-account production login verification. The native Supabase Auth CAPTCHA configuration remains a separate provider setting and cannot be activated using the connected database tools.
