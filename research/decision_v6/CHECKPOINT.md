# V6 research checkpoint — 8 December 2026

Research only: no production deployment or merge. Main remains cf89118d3bb778408b6e9c9c4ec6f74f120cac03. V5 remains frozen. The original stress generator and data SHA-256 are unchanged: 115d36f40aecc17f65e7b10bd3bcaffc8b32c4c5f90cc83bfcb8895bf4b10208.

## Controlled comparisons and preserved first-pass results

- V5 60k: 43,011/60,000, routing precision 90.81%, review recall 74.97%, dual exact 55.77%.
- V6 first revision: 56,818/60,000, precision 98.14%, review recall 98.56%, dual 92.87%; all 7,875 historical cases correct. Run 48057623775.
- V6 second revision: 60,000/60,000 but historical regressions, rejected. Run 48058049561.
- V6 corrected checkpoint: 60,000/60,000 and 7,875/7,875 historical. Run 48058573593.
- Controlled first-pass 78 base scenarios + 312 nuisance interventions: V5 46/78, V6 51/78; V6 37/45 correct automatic routes, 14/16 mandatory reviews. Run 48058729375.
- Controlled inspected regression subsequently 390/390. Run 48059330040.
- First pass separate 96 base cases: V5 88/96, V6 89/96, 24/24 dual, precision 75/79, review 14/16. Run 48060153489. After corrections 96/96 inspected. Run 48060864298.
- First pass separate 48 contrast pairs: V5 87/96, V6 91/96 (94.79%), precision 72/74, review 19/20, 43/48 pairs both correct. Run 48060964835.
- Graph candidate at 37d1e958dc8a99c4041a05fd50e77b3b3037e014: 68,361/68,361 inspected decisions; isolated Deno runtime median 0.223406 ms, p95 0.322170 ms, peak sampled RSS 96,477,184 bytes; no extra runtime weights. Runs 48060864298 and 48060964835.
- Learned atomic verifier: 6,000 synthetic train complaints, 6,590 distinct labeled units, calibration 1,200, selected graph-only policy; atomic calibration 1,140/2,023 exact. No improvement from verifier; do not add it to runtime. Run 48059699857.

## Interpretation

The 60k dataset has 60 base incident families and reused composition patterns. All corrected tests are inspected regressions, not evidence of real-world 100% accuracy. First-pass challenge results remain separate and failed the fresh precision/review targets. No independent human labels or actual hosted Edge integration tests. Do not interpret a successful regression workflow as production acceptance. Any next release candidate must satisfy independent fresh evaluation and application integration tests, then receive explicit release approval. No private citizen data was used.
