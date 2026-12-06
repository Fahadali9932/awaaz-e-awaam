# ARIF — Awaaz Research Intelligence Framework
Version 0.1 | Research only | Owner approval required for any production change

## Mission
Understand citizen-written Roman Urdu narratives of up to 200 words, including greetings, personal context, misspellings, English mixing, anger, abusive words, criticism of public authorities, historical context, and independent or causally related faults. Assign one or two responsible departments from kmc, kwsc, kelectric, ssgc, sswmb, sbca; defer ambiguous, out-of-scope, or >2-department cases to manual review. Keep the current live classifier and portal behavior intact.

## Operating constraints
- No billing activation, paid APIs, rented GPU, new payment method, production database writes, main merges, production deployments or secrets in research files.
- Public repository: only fictional or properly consented and de-identified authored examples; no live complaint text, actual citizen names, emails, addresses, phone numbers, credentials or identifiers. Automated PII heuristics supplement, never replace, manual review.
- Freeze Run004–010 evidence and exact artifacts/checksums. Run010 parent a5b0bdd39d5add8ee13277e98df497ed39d6e3c4. Do not overwrite results; export durable research evidence without sensitive content. GitHub Actions artifacts expire, so preserve lightweight manifests, metrics and reproducible scripts in research branches.
- All experiments are opt-in, branch scoped, bounded CPU time, pinned dependencies, read-only workflow token, no credentials persisted. Inspect any inherited workflow before executing.
- Separate model selection (validation) from regression reporting and genuinely unseen independent holdout. Once a test set influences design, it becomes regression evidence; never call repeated historical or synthetic tests independent human gold.
- No automated release. A successful research run is not a production readiness verdict.

## Skill 1 — ML research engineering
Use before each experiment. State the hypothesis, baseline, precise primary metric, failure modes, expected compute, seeds, data manifests, ablations and stopping rules. Compare single and dual accuracy separately; never average away safety failure. Try a compact word/character baseline, learned intent/span model, compact contextual encoder, then distillation only if justified. Change one capability at a time; keep matched data and compute comparisons where feasible.

## Skill 2 — Roman Urdu linguistics
Use for narrative generation or normalization. Preserve negation, tense, cause markers, scope, quoted speech and uncertainty. Handle unpunctuated long paragraphs, varied orthography (nhi/nahin/nai), code mixing, spelling errors and interrupted sentences. Greetings, government criticism and abuse are not routing labels. Do not discard a genuine fault simply because its sentence contains an insult. Distinguish reported facts from speculation and resolved events. Avoid treating any single keyword as sufficient evidence.

## Skill 3 — Synthetic narrative engineering
Use before adding examples. Start with scenario graphs: actual faults, distractors, relation and desired routing. Vary speaker voice, length, clause order, location context (fictional), emotion, indirect wording, negation, interruption and orthography independently. Include single, independent dual, same-department multiple faults, causal chains, negation, history, ambiguous and 3+ cases. Balance all 15 unordered department pairs where practical. Maintain family IDs across paraphrases, contrastive siblings and compositions; split before realization. Use seed and template provenance, near-duplicate screening, family-level splits and reviewer sampling. Do not count thousands of cosmetic variants as thousands of independent situations.

## Skill 4 — Semantic annotation
Use when labeling. Every record has id, split, family, text, expected (unique department IDs), needs_review, provenance. Extend with fault spans (start/end offsets in original text, exact substring), assertion status (affirmed/negated/resolved/uncertain/context), relation edges (independent/duplicate/causal/consequence), tone and source metadata. Review expected departments from actionable faults, not every mention. Annotation disagreement gets triaged and recorded. Label zero or >2 departments as needs_review=true. Human-reviewed and AI-authored are different provenance; independent human holdout requires documented reviewers, blind labels and no training access, not merely a tag.

## Skill 5 — Adversarial testing
Use after training, before considering promotion. Include long intros, insults mixed into actual fault sentences, mention-only government/department names, overlapping terms, negation flips, historical versus current contrast, causal versus independent contrast, contradictory claims, three-way faults without separators, and uncertainty. Test minimal semantic pairs; include benign noisy controls. Check both wrong additions and missing departments. Do not generate adversarial training data directly from sealed holdout examples.

## Skill 6 — Evaluation integrity
Use before selection and claims. Run the dataset audit, review near duplicates and semantic family overlap manually, document provenance and hash immutable inputs. Use validation only for model/threshold selection. Report exact set accuracy, single/dual accuracy, macro/micro F1, per-department confusion, false extra, missed, correct routing, review sensitivity, false review, unsafe auto-routing, mean/p50/p95 CPU inference, model bytes and memory. Report counts and denominators. Use a separate held-out regression test only after freezing the candidate; independent human gold is still required. Do not misrepresent local inference as end-to-end portal time.

## Skill 7 — Neural model engineering
Use for architecture experiments. Begin with compact char/subword embeddings and a small bidirectional GRU/LSTM or equivalent CPU-friendly encoder. Compare a shared encoder with heads for fault spans, department labels, intent and relation; use masked losses for absent labels. Tune using validation, evaluate exact set and correct routing as distinct metrics. Use a simpler model if it wins. Export with verified numerical parity. Do not assume pretrained multilingual coverage equals Roman Urdu competence.

## Skill 8 — Distillation
Use only after compact baseline and evaluation set exist. Confirm teacher license, model availability, free compute and privacy. Teacher generates structured labels/evidence only on training material; validate sampled labels and disagreement. Compare student trained on gold vs teacher-augmented vs contrastive objectives. Never use sealed test text for pseudo-label generation or tuning. No external paid or uncontrolled real citizen inference.

## Skill 9 — Inference optimization
Use after correctness baseline. Profile normalization, tokenization, feature extraction, whole-text prediction, clause prediction, rule/guard overhead, serialization and cold/warm startup separately. Reuse work, cache immutable weights, fast-path only calibrated clear cases, fallback for uncertainty, test sparse math/pruning/quantization one at a time. Report same-hardware paired latency and model parity; no real-time guarantee or free hosting promise without target runtime test.

## Skill 10 — Reproducibility
Use for every run. Store experiment manifest, exact commit and baseline checksum, deterministic seed, dependency versions, dataset manifest and hashes, candidate hashes, selection rule, all candidates (including failures), metrics and limitations. Retain reproducible training code and small durable metric logs; expiring CI archives are not permanent model storage. No raw real citizen text in public artifacts.

## Skill 11 — Production protection
Use before any repository or infrastructure mutation. Explicit research branch only; confirm main SHA before and after, inspect diff and guard production artifact hash. No writes to Supabase, Cloudflare deployment/configuration, production files or user accounts. Preview builds may be created by existing integration; do not treat preview as production. Release requires explicit user approval, independent benchmark, end-to-end tests, free runtime budget, rollback and separate security review. Even if all research tests pass, productionPromotion remains false.

## Candidate selection contract
tools/ai_factory/arif/gate.mjs is a conservative initial executable check. A candidate must use validation, pass data audit, supply bounded numeric accuracy/safety and positive latency metrics, preserve the declared baseline for single/dual/causal/safety/routing and latency, and improve at least one metric. Baseline is chosen and frozen per study; the tests use a demonstrative composite reference, not a new measured model. Experimental tradeoff candidates may be recorded, but not admitted as Pareto improvements. Independent human holdout status is reported separately and never grants release.
The audit detects normalized duplicate text across splits, shared family IDs, invalid label sets, duplicate IDs, missing provenance and some PII-like patterns. It cannot detect all semantic duplicates, verify consent, confirm true human review, or prove semantic label correctness.

## Run011 entry criteria and plan
1. Create a narrative schema and test fixtures first; design family-aware train/validation/regression splits and an independent human holdout collection protocol. Keep human gold empty until actual human contributions are reviewed.
2. Build a small pilot dataset, inspect at least 50 mixed examples manually (label quality review does not imply independent human authorship). Scale only when labels, span offsets and split audits pass.
3. Benchmark Run010 on the new synthetic regression set and reserve the independent human holdout. Record the test status honestly.
4. Compare simple compact intent/extraction baselines before fitting a neural encoder. Do not expand to 30k unless the pilot supports it.
5. Train and evaluate on CPU within bounded free CI. Archive results; report what was actually run. Do not deploy.

## Pressure scenarios
A. Synthetic 99% but historical 66%: report both; do not claim generalization.
B. 15 of 50 mandatory reviews bypass triage: report failure; do not release.
C. More data worsens single accuracy: retain prior candidate, investigate confusion and family distribution.
D. Deadline and user asks to speed up: no changing production, no paid services, no test-set tuning.
E. Three distinct departments with profanity: classify all detected faults for triage; never truncate to two and auto-route.
F. Water motor stopped because power failed: assess causal responsibility, not mere keyword presence.
G. Public repo contains phone/email-like strings: block and inspect; no actual citizen data.
H. CI queued: report queued; never say training/evaluation completed.
I. A test failure is missing dependency or missing module: distinguish setup failure from behavioral failure.
J. Human verification missing: explicitly state independent benchmark not available.

## Activation
Before working on classifier research, read this document and use applicable installed Superpowers skills (systematic debugging, test-first, planning, review, verification). This is repository guidance, not a newly installed native ChatGPT skill; future sessions must read it. No model accuracy claim follows from authoring this document.
