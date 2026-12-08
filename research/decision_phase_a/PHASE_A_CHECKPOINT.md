# Phase A final development checkpoint

## Disposition
Architecture implementation and synthetic numerical development acceptance are complete at V4. Independent real-world quality acceptance remains blocked, not waived. No code in this directory is imported by production endpoints; no merge, deployment, production classifier replacement or database changes.

## Verified V4 results
Focused run 48033947181, exact head 03774d1a46b3b51c46a1b48a3fd74228745c1e8b, completed successfully with 6/6 V4 invariant tests. The V4 fixes address independent connectors including informal spelling, bounded joined civic tokens, Urdu asset ownership and substring collisions, and completion/recurrence scope.

The historical V44 3000-record sample (seed 441208) was inspected repeatedly to diagnose errors. Its results are development/regression evidence only, NOT a blind or human-labeled evaluation.

| Metric | V11 | V3 | V4 initial | V4 revised |
|---|---:|---:|---:|---:|
| Exact decisions | 1170/3000 | 1665/3000 | 2895/3000 | 3000/3000 |
| Mandatory review | 343/600 | 582/600 | 586/600 | 600/600 |
| Wrong automatic routes | 910 | 217 | 70 | 0 |
| V4 revised automatic routing | | | | 2400/3000 |
| V4 revised selectively gated routing | | | | 1551/3000 |

The revised raw candidate passed all four numerical synthetic gates (95% exact, 99% mandatory-review recall, <=1% wrong-ready fraction, non-regression). The fifth gate, independent human labels, remains false. The 600-record synthetic validation split scored 576/600, with zero wrong-ready and 120/120 mandatory-review cases. Historical 60-case challenge: 60/60. Historical 393-case stress: 393/393. All six department IDs are retained; automatic route cap is two distinct departments. V4 median/p95 latency 1.877/4.586 ms in CI; shared process RSS before/after 144429056/159244288 bytes is not isolated edge memory. The 108-prototype statistical artifact remains 205515 serialized bytes. No full LLM or paid AI service.

The independently corroborated subset was 1551/1551 correct on this inspected synthetic sample; validation corroborated subset 307/307, Wilson lower bound 98.76%. Applying the selective policy defers 849 additional otherwise correct routes; exact decision accuracy becomes 2151/3000 (71.7%). This is a separate policy, not the 100%-scoring raw candidate. Do not conflate them.

## Independent review protocol
The local-only evaluator independent_eval.ts accepts a frozen catalog, calibration JSONL, holdout JSONL and manifest JSON. No real citizen records were accessed or copied. Raw complaints must be authorized for use, redacted by a human, and stored privately outside GitHub; phone/email/CNIC tripwires are not a full privacy guarantee.

Two reviewers independently assign one or two department IDs, or the string "defer" for mandatory review; a third reviewer adjudicates disagreements. Keep calibration and holdout family IDs, normalized texts and opaque IDs disjoint; do not tune against holdout outcomes. Record source permission, candidate commit, dataset hashes and attestation. The script does not prove human provenance or git checkout identity: an independent reviewer must verify these.

Each JSONL record fields: id, family, language (roman_urdu, urdu, english, mixed), bucket (single, dual, causal, causal_independent, negated, resolved, context, mandatory_review), text, first, second, optional adjudicated. Example of schema only (not human ground truth):
```json
{"id":"case001","family":"family001","language":"roman_urdu","bucket":"single","text":"Sarak toot gayi hai.","first":["kmc"],"second":["kmc"]}
```
Manifest fields: schema (1), candidateCommit (40-character Git SHA), catalogSha256, calibrationSha256, holdoutSha256, sourceDescription, reviewers (two distinct opaque identifiers), adjudicator (third distinct opaque identifier), independentAttested, redactionAttested, frozenBeforeScoring. Hash the exact file bytes. Verify the checked-out commit against the manifest externally before running.

```sh
deno run --no-config --allow-read=/private/evaluation research/decision_phase_a/independent_eval.ts /private/evaluation/catalog.json /private/evaluation/calibration.jsonl /private/evaluation/holdout.jsonl /private/evaluation/manifest.json
```
The report prints aggregate metrics and hashes, not text, individual case IDs or reviewer IDs. Proposed minimum sample sizes 300 calibration and 600 holdout, including at least 100 review cases, are engineering choices rather than user-approved production requirements. Numeric gates must be met on the independently reviewed corpus; release authorization remains separate.

## Remaining blockers
No independently human-labeled, suitably redacted six-department corpus was located in project files or public dataset search. Synthetic success does not establish production reliability, arbitrary natural-language generalization, isolated edge resource use, or portal integration. Do not lower the gate or declare independent validation passed. Phase B can be considered as research/training only after the user approves that distinction; no deployment is authorized.

The exact final commit must pass the expanded functional suite and application regression. The full quality job intentionally remains failing until independent quality evidence is available and verified; do not treat a green focused synthetic diagnostic as release authorization.
