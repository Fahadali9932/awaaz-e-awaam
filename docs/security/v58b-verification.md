# V58B isolated verification

The old V13.12 staging harness pointed to the project that now serves production. That target is explicitly disabled; use the local Auth integration workflow instead. No hosted fixture creation is authorized by this change.

The local Auth test creates seven synthetic users in a disposable Supabase stack and tests real JWTs against a minimal schema with the current deployed authorization function and RLS definitions. Tests use genuine TOTP enrollment and verification for heads/admin, password-only officers, restricted columns, cross-owner/cross-department isolation, and session revocation. This is not a complete production penetration test.

Provider CAPTCHA and direct provider password screening remain configuration-level gates; do not enable CAPTCHA until staff, citizen, and email recovery clients send compatible provider challenges. Staff HttpOnly cutover requires a separate tested gateway and must not reuse citizen tokens or shared browser authorization.

## Isolated concurrency

The quota suite executes 2,000 concurrent application-level quota checks against in-memory SQLite using the actual gateway rate-limit implementation. It verifies per-IP and shared limits, recovery at the next window, and forwarded header rejection. This measures quota correctness, not Cloudflare D1 or hosted service capacity; no production load is generated.
