# Phase C — Computer Architecture

## Scope
Measure the actual frozen TypeScript classifier and predict its computational cost, then simulate an equivalent native raw scoring kernel with Valgrind Cachegrind. The brief does not identify a mandatory simulator. Cachegrind is selected as a reproducible cache/branch architecture simulator; if the course prescribes another simulator, this remains an explicit rubric confirmation item. This is not gem5, a full CPU pipeline simulation, a real hardware counter measurement or a simulation of Deno's JIT.

## Source-level inference cost
Let F = word vocabulary plus character vocabulary size, K = total calibrated fold count (or one direct logistic head per class), Z = nonzero entries of the actual extracted feature vector. Each invocation of predictV11RawProbabilities scans F*K features, performs Z*K multiply/add pairs and K sigmoid evaluations. Dense feature storage is 8F bytes; numeric coefficient payload 8FK bytes, excluding JSON/JS object and allocation overhead. Logical reads do not equal DRAM traffic. Text extraction also enumerates word unigrams/bigrams and character 3–5 grams; feature vector initialization and vocabulary key enumeration depend on F. Whole-draft inference can call raw scoring again for clauses; its total cost is not one raw kernel invocation.

## Experimental protocol
18 fixed synthetic short/long examples across all departments and causal, independent, negated, resolved, vague/out-of-scope scenarios. No actual citizen data. TypeScript profiler measures feature extraction, actual raw probabilities, and complete assessComplaintDraft separately, with warmups and repeated timings. Export actual feature vectors, classifier coefficients and expected probabilities in bounded binary format. Compile native C with optimization, no fast math and no fused multiply-add contraction. Check all native probabilities against Deno within 1e-10. Native wall time measured outside simulator. Fit a simple nonnegative timing model (intercept plus nonzero feature count) on first 12 cases, predict 6 held-out longer cases, report MAE and MAPE even if inaccurate. This is a calibrated estimate, not a universal latency guarantee.

Run Cachegrind twice on native kernel with same 18 vectors and repeat count:
- I1 32 KiB, 8-way, 64-byte line; D1 32 KiB, 8-way; LL 256 KiB, 8-way.
- I1 32 KiB, 8-way, 64-byte line; D1 64 KiB, 8-way; LL 2 MiB, 8-way.
Cache and branch simulation enabled. Parse counters attributable to score_kernel, exclude loader and caller; note exp library function work is not included in that function's own counters. Cachegrind LL is a simplified unified last-level cache. Do not claim real CPU cycle counts, exact hardware cache rates or production time from simulator counters. No measured cache improvements invented.

## Security and acceptance
No service exposure, real user input, secrets or production changes. Export only static synthetic features and existing model numbers; do not upload raw fixture as evidence. Restrict Deno write permission to temporary output directory. Native fixture dimensions and values validated before computation; malformed/truncated fixture must fail. Run native sanitizer verification on valid fixture and malformed dimensions/truncation, Phase A/B regression tests, source/model integrity checks, typecheck and simulator parser tests. All must pass; parity and cost assertions are explicit. No guaranteed absolute absence of vulnerabilities. Phase D remains gated until observed results. Full application regression and final integrated security/deployment gates remain.

## Reproduction
Use GitHub Actions academic-phase-c.yml (Linux, Python 3.11, Deno 2.2.12, system C compiler and Valgrind). Artifact contains Deno profile, native profile, raw simulation counters, hardware/compiler metadata, annotated summaries and final report. No raw fixture upload. Production remains untouched.
