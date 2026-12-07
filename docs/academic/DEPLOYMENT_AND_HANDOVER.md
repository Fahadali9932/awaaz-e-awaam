# Deployment and handover note — Awaaz-e-Awam

## Current release boundary
Public site: https://awaaz-e-awam.pages.dev/ (academic project, not an official government service).
Production baseline pinned in this package: 631731cdee3d41fcf7e3edc8f18b9c125fff865f. Verify actual canonical deployment and current main before any later release. Cloudflare Pages hosts the frontend; Supabase provides authentication, PostgreSQL and edge functions. Do not reuse obsolete project references or deployment commands from historical ML documents without checking live configuration. The academic A–D modules are isolated lab tools and do not replace production intake. The FST shadow disagreements prohibit promoting it into authoritative routing at this stage. No database migration, credential change, edge deployment or public service exposure is required for academic evidence.

## Reproduction
- Application: Node 24, npm ci, npm test, npm run lint, npm run build. Use approved public environment configuration only; never expose service-role secrets in frontend env.
- A: Python 3.11, run unittest discovery in academic/phase_a and evidence.py with a temporary output directory.
- B: Deno 2.2.12, Python 3.11, Linux; run unittest discovery in academic/phase_b with pattern verify.py, then verify.py with output JSON.
- C: use academic-phase-c.yml for pinned Deno, C build, sanitizers and real Cachegrind simulation.
- D: use academic-phase-d.yml on an ephemeral isolated Linux runner with sudo; never use a shared production host. Captures only synthetic lab traffic.
- E: integrated workflow regenerates all evidence at a common source revision. Historical workflow IDs, exact hashes and artifact links in EVIDENCE_MANIFEST.json. Save ZIPs before expiry.

## Release checklist (requires separate explicit approval)
1. Verify PR head and diff against current main; confirm only academic/documentation/CI additions and no production changes, and re-run gates on exact release head.
2. Verify integrated A–D evidence, full regression, build and security checks. Record skipped tests and unresolved issues. Confirm current canonical Cloudflare commit and rollback deployment; inspect live configuration without exposing secrets.
3. Confirm scope: academic package merge is not deployment of a new classifier or lab network. Do not expose lab HTTP/TLS services publicly. If a separate production integration is desired, design and review it separately.
4. After explicit approval, merge only the final cumulative PR; preserve prior commits and artifact evidence. Verify whether configured hosting automation triggers a build, then verify canonical status and homepage. No edge/database changes unless separately authorized.
5. If a new public frontend deployment regresses, restore prior verified canonical deployment using hosting rollback, then verify it; do not delete citizen records or perform destructive database rollback. Any production incident requires operator review. No rollback execution claimed here.

## Handover checklist
Deliver to instructor and the intended departmental recipients only after user authorization:
- Source repository and exact tested revision; existing client brief, folio, handover and AI declaration plus this addendum.
- Six-label taxonomy, model/evaluation documentation, dataset limitations and instructor exception confirmation.
- A–D evidence ZIPs: full state tables/graphs; profiling JSON; simulator reports; PCAP and topology. Final integrated ZIP and verification links.
- Public site link and role-specific demonstration instructions. Credentials transferred separately through an approved secure channel, not this document.
- Responsible operator, contact details, date, scope, recipient signature/acknowledgement: to be completed by actual parties. No names, signatures or receipts fabricated.
- Demonstrate citizen/HOD/officer flows with approved test accounts and non-real data; no unsolicited live complaint submission.

## AI assistance disclosure addendum
ChatGPT assisted with code generation, test construction, synthetic examples, CI troubleshooting, interpretation and academic documentation. Human contributors must review and understand submitted work and follow course disclosure policy. Synthetic labels and AI-generated examples are not independently human-labelled public posts. The frozen deployed classifier is a lightweight trained model; pretrained encoders were evaluated in isolated research branches, not selected for production. No claim that AI work was entirely human-authored. Add to existing declaration subject to actual contributor review.
