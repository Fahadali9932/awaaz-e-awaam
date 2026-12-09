# SCAR Phase 10 development decision record

Status: NOT ACCEPTED. All findings use previously used V56 synthetic development partitions (6,000 train, 1,500 calibration, 1,500 threshold/development); no independent Phase 11 benchmark accessed. Language screening is heuristic; structural audit does not establish label validity or real-world representativeness.

## Reproducible runs
- 48293326538: 34 component tests passed after lexical caching.
- 48293326558: matched initial model training complete. 600 eligible singles and 900 boundary cases in threshold development.
- 48293875371: 12 class-weight/regularization/feature-block refinement candidates; selection by calibration raw accuracy, fresh development reported.
- 48294237440: learned clause experiment / gold-span oracle diagnostic, completed; calibration gate failed.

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

## Clause experiment result (48294237440)
39,426 annotated training spans (6,600 active department spans; 32,826 none). On 600 eligible fresh-development rows: raw 467/600, exploratory correct 197/600, wrong 16, false review 387; 144/900 boundary false accepts. Calibration gate failed (225/600 correct, 5 wrong single routes, 49/900 false accepts). Oracle diagnostic using gold active spans found 119/600 supported by the hand parser versus 109/600 full text, so perfect span isolation alone does not resolve the recognition gap. Gold spans are diagnosis only and never used as test-time prediction inputs. No model promotion or Phase 11 access.

## Token contextual learner (48295011189)
Completed at commit ae8f4b2c25d80ade3c46c77571b086f923d68fd0. From-scratch hashed token features and SGD logistic loss; 347,475 tokens (72,410 active departmental labels and 275,065 none). Token-only raw 504/600; document-only raw 490/600. Exploratory policy selected on calibration: 407/600 correct fresh-development, 40 wrong, 153 false reviews; 113/900 boundary false accepts. Calibration zero-error policy had 115/600 correct on calibration but on fresh development 123 correct, 1 wrong and 12 boundary false accepts. Strict gate false. Token learner is research-only and does not implement all hard semantic safety gates. No deployment, no independent benchmark access.

Train-only annotation-derived dataset refinement run 48295332622 launched at 9a9c363bbfeaa07200aa45409e2e9b533d6058bc. Completed successfully as a software run; acceptance gate failed.

## Data refinement result (48295332622)
Extracted 3,836 unique train-only active spans after excluding 16,626 span occurrences overlapping historical development texts/spans. This exposes phrase-level overlap despite document/family audit; historical development is not independent. Eight weight/balance variants compared; selected span weight 1 and balanced class weighting using calibration raw 525/600. Fresh development raw 490/600 (81.67%), exploratory correct 365/600, wrong 30, false reviews 205, boundary false accepts 133/900. Strict calibration gate failed. Data refinement did not outperform contextual token learner. No candidate promoted. Phase 10 remains blocked by measured errors and lack of independent human-adjudicated data. All work research-only.
