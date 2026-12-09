# SCAR Phase 10 development decision record

Status: NOT ACCEPTED. All findings use previously used V56 synthetic development partitions (6,000 train, 1,500 calibration, 1,500 threshold/development); no independent Phase 11 benchmark accessed. Language screening is heuristic; structural audit does not establish label validity or real-world representativeness.

## Reproducible runs
- 48293326538: 34 component tests passed after lexical caching.
- 48293326558: matched initial model training complete. 600 eligible singles and 900 boundary cases in threshold development.
- 48293875371: 12 class-weight/regularization/feature-block refinement candidates; selection by calibration raw accuracy, fresh development reported.
- 48294237440: learned clause experiment / gold-span oracle diagnostic, result pending at record creation.

## Measured results
| Candidate | Raw correct / 600 | Exploratory correct / 600 | Wrong single routes | Boundary false accepts / 900 | Gate |
|---|---:|---:|---:|---:|---|
| NB | 394 | 87 | 36 | 89 | failed |
| LR | 458 | 95 | 28 | 70 | failed |
| SVM | 480 | 94 | 24 | 70 | failed |
| Refined text-only SVM, C=4, no class weights, strict | 492 | 98 | 19 | 77 | failed |
| Refined text-only SVM, incomplete fallback | 492 | 395 | 74 | 328 | failed |

Baseline threshold search used threshold development directly; refinement selected thresholds on calibration (including temperature-fit data); neither constitutes independent policy validation. All fail-closed policies return review rather than authorize routes. No model promoted. Refined text-only SVM is a diagnostic ablation, not the approved final hybrid architecture.

## Parser diagnosis
Only 109/600 singles have unblocked correct semantic evidence. The other 491: 359 incomplete fallback, 65 ambiguity blocks, 52 wrong semantic candidates, 10 no-active-fault blocks, 5 multi-department blocks. These categories are measured against synthetic labels; do not presume every label is adjudicated correctly.

Phase 10 acceptance is blocked. Do not begin Phase 11 or deploy. Next work: inspect learned clause/active-span diagnostic, repair parser errors by category with targeted regression tests, adjudicate representative real Roman Urdu single and boundary cases, add family-separated data rather than inflate repeated templates, retrain and recalibrate. Keep 100% locked-single target as a test objective, not a guarantee. No pretrained weights or external inference.
