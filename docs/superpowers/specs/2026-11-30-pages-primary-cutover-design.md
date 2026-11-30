# Awaaz-e-Awam Pages Primary Cutover

## Intent

Make `https://awaaz-e-awam.pages.dev` the public, free primary address without interrupting the current Worker. It must retain the approved staging Supabase client configuration, keep staff and account routes out of search, and make the existing red Awaaz-e-Awam mark reliably discoverable as the browser icon.

## Goals

- Build a Pages-compatible static package with canonical URLs, sitemap, robots rules, SPA fallback, and response headers for the Pages origin.
- Publish only after local verification and a live Pages smoke test.
- Keep the Worker live until Pages is verified, then prevent duplicate Google indexing on the Worker.
- Configure Supabase Auth to allow only the exact Pages production origin and its required callback paths.

## Non-goals

- No new paid service, domain, database, Supabase branch, redesign, or classifier changes.
- No staff login claim without supplied credentials.
- No deletion of the Worker, Pages project, backend, or existing records.

## Approaches

1. Connect the existing Pages project to `Fahadali9932/awaaz-e-awaam` / `main` for automatic production builds, then deploy the verified commit. This retains ongoing deploys and is preferred because the project already exists and Cloudflare has repository permission.
2. Use Pages Direct Upload for the first build. This is a safe fallback only if the Git connection cannot be established; it requires repeating uploads for later releases.
3. Keep the Worker as the production origin. Rejected because the requested free Pages address would not become primary.

**Selected approach:** Git-connected Pages deployment, with Direct Upload only as the fallback. The Worker remains live until the Pages verification checklist passes.

## Constraints

- Use the approved `jvbulmmdwovtgaxojxhn` Supabase project and a public client key supplied only as a Pages secret/build variable.
- Canonical, robots, and sitemap origin: `https://awaaz-e-awam.pages.dev`.
- Index only `/`, `/about`, `/contact`, `/faq`, `/privacy-policy`, and `/terms-of-use`.
- Mark admin, department, authentication, dashboard, submission, tracking, and account pages `noindex, nofollow, noarchive`.
- Keep exact production Supabase Auth allow-list entries rather than broad wildcards.
