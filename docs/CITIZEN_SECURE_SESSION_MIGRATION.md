# Citizen-only secure session migration — implementation gate

## Status

The server-side session core is isolated on a feature branch. It is not registered in
Cloudflare Pages routing and is not used by the React application. Do not merge or
deploy the migration until every gate below passes. The last known working
production revision at the start of this work is 7954b8dcd1c10999f5f185b0fc8e8628e9845ebe.

## Security contract

- The browser receives a random 256-bit opaque identifier in a host-only
  `__Host-awaaz-citizen` Secure, HttpOnly, SameSite=Lax cookie, scoped to Path=/.
  Lax permits safe top-level navigation from email; mutations still require an
  exact configured HTTPS Origin and a custom CSRF request header.
- D1 holds the SHA-256 identifier hash and AES-256-GCM encrypted provider tokens,
  never the raw cookie value. The encryption key is an independent server
  secret, not a VITE variable, committed file, or public Supabase key.
- The server validates the Supabase user and the RLS-protected profile role
  before opening citizen access. No service role or staff credential is needed.
- Standard sessions: browser-session cookie, 60-minute idle limit, 12-hour
  absolute limit. Remembered sessions: 24-hour idle limit, 30-day absolute
  limit. These are proposed policy values, enforced server-side.
- A conditional SQLite update serializes refresh-token rotation across requests.
  A crashed or uncertain refresh fails closed instead of replaying a possibly
  rotated token. Concurrent callers retry a transient 503.
- Device IDs are separate from bearer identifiers. List/revoke operations are
  restricted to the authenticated citizen. Deleting a BFF session immediately
  prevents new BFF requests with that cookie; in-flight operations and existing
  upstream JWTs cannot necessarily be revoked instantly. Current-device logout
  also attempts provider-side local session revocation.
- Responses containing private information are no-store. No auth tokens may be
  returned in JSON, written to localStorage, exposed to service-worker caches,
  or forwarded to unrelated origins.

## Integration and release gates (not complete)

1. Establish a dedicated free-tier D1 preview database and secure runtime key,
   verify its schema and limits; bind only an isolated preview before production.
2. Complete registration and email-link handling with server-side code exchange.
   Supabase's PKCE links depend on the initiating browser's verifier. Test
   same-browser and different-browser/mobile email links; if a token-hash
   template/redirect change is needed, coordinate it with the existing live
   Auth configuration rather than silently breaking the workflow.
3. Implement a same-origin citizen API boundary for complaint list, submission,
   guest tracking/claiming, profile/identity and password update; allow only the
   known operations and retain the actual citizen JWT and RLS on upstream calls.
   Do not introduce a generic authenticated proxy. Handle existing live updates
   without giving the browser a reusable Supabase access token.
4. Migrate citizen React routes, header, complaint flow and dashboard to the
   server contract. Make the existing Remember me checkbox functional and add
   device controls to the existing citizen workspace; preserve the approved
   registration/recovery/duplicate-email dialogs, language toggle and UI.
   Do not alter staff/Admin auth context, staff MFA or shared staff storage.
   Remove legacy citizen localStorage auth safely without deleting staff sessions.
5. Revoke previous citizen sessions after password recovery and verify upstream
   revocation semantics. Add bounded expiry cleanup and rate-limit controls.
   Test both standard/remembered cookies, malicious origins, account isolation,
   refresh races, logout/device revocation, stale/forged cookies, role changes,
   broken provider/DB, no token leakage, and no sensitive cached responses.
6. Run CI and real-browser preview tests on desktop, tablet, 390px and 320px:
   signup/email confirmation, duplicate account, login, remember me, recovery,
   complaint submission, tracking, claiming, live status, logout, and separate
   HOD/officer sign-in + MFA. Verify production-free-tier usage and rollback.
   Only then configure production binding, merge and confirm live deployment.

## Reference

- https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html
- https://supabase.com/docs/guides/auth/sessions/pkce-flow
- https://developers.cloudflare.com/pages/functions/bindings/
