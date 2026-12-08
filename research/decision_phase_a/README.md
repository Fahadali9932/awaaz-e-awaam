# Classifier decision Phase A — research-only implementation

## Baseline audit
Pinned main: cf89118d3bb778408b6e9c9c4ec6f74f120cac03. V11 engine blob 1f2cc58742518def2ccf0d1b3577cc7c8737b22b; model expected blob 4c850fd5c7339b38c6c7a6bd202557a3c0277c86 (verified by CI). This is a new classifier research phase, not the previously merged academic automata Phase A.

V11 already uses word and character TF-IDF, fold calibration, contextual lexicons, clause segmentation, relation edges, and a clarification API. We preserve those investments. The audit found:
- segmentSpansWithOffsets handles several Roman Urdu separators but not all explicit English/Urdu independent markers;
- analyzeComplaintRelationAware uses both whole-text and local rules, including a whole-text fallback; causal suppression may affect a later independent fault, and negative/contextual mentions may compete with active ones;
- classifyV11RelationAware adjusts selected/unselected probabilities to threshold boundaries; these adjusted scores must not be represented as calibrated probabilities of exact routing correctness;
- assessComplaintDraft can return ready with a department array without enforcing a two-department cap itself. The shadow policy therefore checks the cap directly. The reviewed submission function does not itself enforce a two-department cap at the point where it constructs issue objects; the downstream database contract was not reverified in this phase. Existing privacy and location controls must not be bypassed.
- The prior V44 experiment (draft PR #42) is separate and is not adopted here.

## Five implementation areas
1. Audit: source review above, reproducible pinned baseline and comparison suite.
2. Context: explicit independent boundary extraction (Roman Urdu and selected English/Urdu markers), causal text retained, source offsets relative to trimmed input. Bounded linguistic projection preserves asset ownership, negation and explicit completion and maps projected spans to source intervals.
3. Issues: scoped evidence records, per-clause active evidence, deduplication by department; possible uncorroborated issues cannot silently disappear. Evidence records contain no free-text spans.
4. Reasoning: reuse V11 negation, historical/resolution, contextual landmark/recipient, consequence and actionable predicates. Independent scope provides a second opportunity to detect a distinct fault. Conflicting scope or unresolved additional evidence defers routing rather than assuming intent.
5. Decision: deterministic candidate policy, max two auto-routed departments, baseline mandatory review retained; limited historical and vague-question recovery only on explicit affirmative repair proof or bounded lexical grounding, with ambiguity and evidence gates. Raw score corroboration for locally recovered routes; rule-only vs corroborated confidence labels. Non-ready states return no authorized departments; proposed candidates are diagnostic only. No database mutations or external APIs.

## Verification and release gates
Run from root:
```
deno check --no-config research/decision_phase_a/engine.ts research/decision_phase_a/engine_test.ts
deno test --no-config research/decision_phase_a/engine_test.ts
deno run --no-config research/decision_phase_a/engine_test.ts
deno run --no-config research/decision_phase_a/stress.ts
deno run --no-config research/decision_phase_a/challenge.ts
```
The 32 development fixtures cover six single department cases, dual, causal, causal plus independent, negated, resolved, context, repeated department and mandatory deferral. Tests assert determinism, two-department cap, source offsets, non-ready routing isolation, baseline protection, input bounds and no free text in the response. The benchmark reports exact routing/defer correctness, coverage and observed latency for each bucket against the same artifact. The stress suite uses 393 calibration and 393 evaluation examples (disjoint text and template forms), reports wrong-ready decisions and per-stratum empirical calibration. These were inspected during development, so they are development/stress evidence, not a blind holdout. The fresh challenge suite was added after freezing the candidate; it is still same-author synthetic material, not independently reviewed citizen data. These author-written examples are not a family-disjoint holdout, not calibrated production accuracy, and not a claim of improvement. Compare both coverage and wrong-ready rates, not just accuracy. No production citizen data is used.

The GitHub workflow checks that production and academic trees are unchanged. Before Phase A can be accepted, require green exact-head type checks, safety tests, application regression, independent held-out evaluation with reviewed labels, calibration and latency/RSS evaluation. No deployment or production integration is authorized. Keep existing production privacy, hazard, access, clarification, submission, HOD and officer routing contracts unchanged. The current research module does not perform PII redaction, hazard prioritization or geographic routing, and must not be used as a production substitute. Confidence categories are qualitative; empirical route-level reliability is fitted on the synthetic calibration split and evaluated separately, but is not a production-calibrated confidence score or a release authorization. No synthetic calibration is installed as a production gate. Candidate design is intentionally conservative and may increase human review, especially on language it does not recognize. No self-training is implemented in Phase A.

Status: implementation candidate, unverified until actual runs are observed. The existing classifier remains in use.
