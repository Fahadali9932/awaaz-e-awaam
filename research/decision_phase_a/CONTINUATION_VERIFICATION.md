# Phase A continuation — verification and release disposition

## Scope
This is classifier Phase A, distinct from the already merged academic automata phase. All code is research-only on draft PR #62. Main remains cf89118d3bb778408b6e9c9c4ec6f74f120cac03; no production imports, model promotion, database changes, or deployment.

## Verified observations
- Previous v1 exact head 7a85691d3cdc667b904909a0ba124aa20a039ffa: dedicated run 48028099955 and application regression 48028099961 passed. V1 failed natural-language quality gate (30/60 vs V11 32/60).
- V2 exact head aa6c33449411c0a0bfe6ab58e1e94c6680f4ac95: run 48030136972 reported 13 functional tests passed; 60/60 previously inspected challenge cases and 393/393 previously inspected stress cases. But the 3000-record historical V44 test-family sample (seed 441208) exposed regression: 781/3000 correct (26.03%), 628 wrong automatic routes, 393/600 mandatory deferrals; V11 1170/3000 correct (39%), 910 wrong automatic routes, 343/600 mandatory deferrals. V2 not accepted.
- V3 exact head 05b842201e495f09ae737c921774d16d85d5a4c7: run 48031234612 reported 13 functional tests passed and completed evaluation. V3 uses bounded multilingual concept normalization, scoped discourse roles, tiny supervised 108-prototype classifier trained exclusively on 36 training families, and frozen V11 statistical corroboration. Threshold selection on 600 examples from 12 validation families; never train on test families. Prototype serialized size 205515 bytes.
- V3 on the previously inspected 3000-record benchmark: 1665 correct (55.5%), 1300 ready, 1083 correct ready, 217 wrong ready, 582/600 mandatory deferrals (97%). Median 1.136 ms; p95 2.833 ms in the measured CI process. Corroborated subset 695/697 correct (99.71%); rule-only subset 388/603 correct (64.34%). Historical challenge 56/60; historical stress 333/393. This improves broader exact decisions but regresses on tuned regressions vs v2.
- V3 adds a selective gate: recompute Wilson lower 95% bound from supplied validation counts; only corroborated, eligible one/two-department routes allowed. Unverified or rule-only routes defer. This is a research policy, not an independently calibrated production score. Measure coverage alongside precision; a policy that defers all complaints is not acceptable.

## Evidence provenance
The V44 generator and catalog are pinned to 0d553fffda9c627be89b75b5e3109a9a3c4e140f. The frozen 3000-record sample was created before v3, then inspected while developing v3; do not call its v3 results blind. The 600-record validation sample uses disjoint validation families. All examples are synthetic. No independently reviewed, privacy-redacted human complaint corpus was located; do not imply that synthetic results establish real-world accuracy. No production citizen records were accessed.

## Quality gate
Provisional engineering criteria, not user-approved production thresholds: at least 95% exact decisions, 99% mandatory-review recall, at most 1% wrong-ready fraction, non-regression vs V11, and independent human labels. Diagnostic CI now uploads results and then fails explicitly if any quality criterion is unmet. No merge or deployment. Phase A remains incomplete for quality acceptance. A robust independent corpus and substantive generalization improvement are required; do not tune on the held-out benchmark and then advertise it as independent.

## Remaining limitations
- Concept projection is not a general translator; Urdu-script and English performance is incomplete.
- Scope parsing has limited discourse and anaphora coverage, especially arbitrary negation and causal chains.
- Synthetic reliability gates do not establish production calibration; selective coverage must be measured.
- RSS in the shared-process benchmark includes multiple candidates and loaded data; not isolated production memory.
- New shadow modules do not replace privacy, hazard, authorization, service-coverage or submission contracts.
- V3 has not been wired to the citizen/HOD/officer submission pipeline; no production integration or release authorization.
