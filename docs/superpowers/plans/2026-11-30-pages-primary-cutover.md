# Awaaz-e-Awam Pages Primary Cutover Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish the verified Awaaz-e-Awam build to the existing Pages project at `awaaz-e-awam.pages.dev` while preserving the current Worker during cutover.

**Architecture:** A small origin module supplies the single primary URL to runtime metadata. The build-preparation script emits Pages-native `_headers`, `_redirects`, robots, and sitemap assets from that origin. Existing favicon files are referenced with explicit ICO and PNG fallbacks, and the manifest represents the citizen application.

**Tech Stack:** React 19, TypeScript, Vite, Vitest, Cloudflare Pages, Supabase Auth.

**Spec:** `docs/superpowers/specs/2026-11-30-pages-primary-cutover-design.md`

## Global Constraints

- Use only the approved staging Supabase project `jvbulmmdwovtgaxojxhn` and no service-role key.
- Primary public URL is exactly `https://awaaz-e-awam.pages.dev`.
- Preserve the Worker until Pages end-to-end verification completes.
- Do not change roles, RLS, frozen classifier artifacts, or database schema.

## Review Focus

- Static asset requests must not be swallowed by the SPA fallback.
- Deep links to HOD, officer, and administrator login must return the application shell with noindex headers.
- The Pages production response must emit a valid image content type for every favicon form.
- The public sitemap and canonical must not contain the old Worker hostname.
- Auth password-recovery and confirmation redirects must be allow-listed for the new production origin.

---

### Task 1: Make the primary origin testable and update runtime metadata

**Files:**
- Create: `src/services/siteOrigin.ts`
- Modify: `src/components/layout/ReleaseMetadata.tsx`
- Create: `src/test/SiteOrigin.test.ts`

**Interfaces:**
- Produces: `PRIMARY_SITE_ORIGIN: 'https://awaaz-e-awam.pages.dev'` for runtime canonical metadata and release packaging.

- [ ] **Step 1: Write the failing origin test**

```ts
expect(PRIMARY_SITE_ORIGIN).toBe('https://awaaz-e-awam.pages.dev');
```

- [ ] **Step 2: Run the focused test and verify it fails because the module is absent**

Run: `npm test -- src/test/SiteOrigin.test.ts`

- [ ] **Step 3: Implement the exported immutable primary origin and consume it in `ReleaseMetadata`**

- [ ] **Step 4: Run the focused test and current SEO policy test**

- [ ] **Step 5: Commit**

### Task 2: Produce Pages-native SEO, security, and SPA assets

**Files:**
- Modify: `scripts/prepare-recovered-hosting.mjs`
- Modify: `src/test/ReleaseSeoPolicy.test.ts`

**Interfaces:**
- Consumes: primary Pages origin.
- Produces: `dist/_headers`, `dist/_redirects`, `dist/robots.txt`, and `dist/sitemap.xml` with Pages rules.

- [ ] **Step 1: Write a failing packaging test for the Pages origin and private noindex routes**
- [ ] **Step 2: Run it and confirm the old Worker origin or missing Pages artifact makes it fail**
- [ ] **Step 3: Update the packaging script to emit the Pages origin, preserved security headers, private noindex headers, and catch-all SPA rewrite**
- [ ] **Step 4: Run the packaging test and inspect generated files after a production build**
- [ ] **Step 5: Commit**

### Task 3: Repair browser icon and citizen manifest references

**Files:**
- Modify: `index.html`
- Modify: `public/manifest.webmanifest`
- Test: production package inspection

- [ ] **Step 1: Write a failing production-package assertion for ICO, SVG, 16px, 32px, and citizen manifest links**
- [ ] **Step 2: Run it to verify it fails**
- [ ] **Step 3: Reference the existing approved red ICO and PNG fallback assets and make the web manifest citizen-scoped**
- [ ] **Step 4: Build and inspect the generated package**
- [ ] **Step 5: Commit**

### Task 4: Connect, deploy, and verify Cloudflare Pages

**Files:**
- Modify: Cloudflare Pages project settings only after Tasks 1–3 pass.

- [ ] **Step 1: Configure the existing Pages project for `Fahadali9932/awaaz-e-awaam`, `main`, `npm run build`, and `dist`**
- [ ] **Step 2: Store the approved Supabase URL and public client key as production build configuration, not in Git**
- [ ] **Step 3: Push the verified branch, merge only the reviewed commit to `main`, and confirm the automatic Pages deployment**
- [ ] **Step 4: Check root, public route, HOD, officer, and admin route responses, favicon content types, sitemap, robots, CSP, noindex headers, and backend reachability**
- [ ] **Step 5: Update Supabase Auth Site URL and exact redirect allow-list, then test a no-credential page load only**
- [ ] **Step 6: After Pages verification, change the old Worker to avoid duplicate indexing without deleting it**
