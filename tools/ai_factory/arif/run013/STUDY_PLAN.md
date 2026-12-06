# Run013 — Stage 1 scientific diagnostic study
Frozen baseline: Run012 parent bd467b4eefaa42a06651655a7d71edc3a11b81b9. Main at start cfb5191b903d1cb952dc3cb413605040649af861. No model training, production or database writes. No paid resources.

## Five tasks / decision ledger
1. Freeze: use the original artifact runs (not regenerated model weights). Hash all downloaded files; preserve checkpoint/source references, exact models where available and aggregate results in an expiring research bundle. Identify Run004–006 evidence tracked in Git; do not invent missing checkpoints. Raw legacy complaint datasets are not republished. Their original artifact retention remains a limitation. 
2. Audit: inspect all available train/evaluation data in the archived runs, normalized exact overlap and label disagreement, coverage of departments/pairs, lengths, provenance, repeated fault spans/voices and bounded near-duplicate search. Report observed conflicts; never silently relabel benchmark. Hash identifiers rather than publishing text. Algorithmic audit cannot validate semantic correctness or consent.
3. Root cause: compare frozen production, Run009/010 and Run012 on narrative and historical regression. Partition errors into department-only, review-only, both, missed/extra/mixed; report per category, pair, length bucket, punctuation, per-label precision/recall, coverage, review sensitivity, latency. Compare decisions, not merely department scores. No tuning on these test sets.
4. Oracles: only the annotated narrative set supports actual span oracle. Evaluate active fault text alone and per-span classification union, using frozen models; label removal is counterfactual, not production performance. Guard oracle supplies correct department labels to actual V30.1 guard and zero/>2 triage. Separately preserve the original understanding/clarification state with gold labels. This isolates guard vs upstream error but does not magically rerun the full understanding engine with injected labels. Report exact denominators and failure reasons. No label-aware oracle is a deployable model.
5. Independent evaluation: establish collection plan and schema, holdout remains empty until real volunteers independently author and two reviewers annotate. No AI-generated examples qualify. Keep actual holdout private, hash manifest only, no personal details. No Stage 1 claim of completed independent human validation.

## Acceptance
- Every artifact used verified against recorded source run and checksum; report missing sources.
- Audit shows measured duplicates/conflicts and limitations; don't make data leakage claims solely from lexical similarity.
- Frozen baseline checksums match and production file git blob hash verified. 
- Report category-level and oracle deltas with counts, selection=false and production_promotion=false.
- Human benchmark protocol ready; real independent dataset remains a hard release gate.
- Archive lightweight aggregate report and exact model checkpoint copies if available; no raw text in newly published artifact.
