# Phase A — verified offline acceptance record

## Scope and tested revision
- Tested commit: d0c17fb8813e887751c6a59a063165a1ac5702fb.
- Production baseline: 631731cdee3d41fcf7e3edc8f18b9c125fff865f.
- The three Python files were retrieved via the repository connector and reconstructed in an isolated execution environment. Git blob hashes matched byte-for-byte:
  - automata.py: d2ab09b548c9a4ac4a2b161094c5942da6869a8a
  - test_automata.py: ccb005e99b63dac4d05c7232bb6692b33794f663
  - evidence.py: 24258eca76ba2d659a43d37e2a9b7ef1e4dc656b
- Python 3.13.5; no external Python dependencies.

## Actual results
- unittest discovery: 19 passed, 0 failures, 0 errors; 0.313 s observed in this environment.
- 25,000 random token oracle cases plus 3,000 mixed-text fuzz cases passed within those test methods.
- Full finite-language enumeration, case variants, residual-function uniqueness, output-prefix normalization, deterministic acyclic structure, reachability, idempotence, six-department examples, negation and causal markers, protected identifiers, unknown inputs and punctuation: passed.
- Hostile input, malformed Unicode, input limits, immutable state and bounded-work regression tests: passed.
- Static AST import/call allowlist audit: PHASE_A_STATIC_SECURITY_PASS.
- Evidence generator: passed. DOT graphs rendered successfully by Graphviz for the minimized FST and DFA.

| Metric | Before | After |
|---|---:|---:|
| FST states | 575 | 247 |
| FST arcs | 574 | 397 |
| Recogniser states | 575 | 245 |
| Recogniser arcs | 574 | 395 |

178 accepted spellings. FST output equivalence and recogniser language equivalence established exhaustively on the defined finite lexicon. The recogniser is partial with one implicit rejecting sink. Lexicon SHA-256: 8f2b51412e03e6391231817acb4a5ad84018e92bd795a2a5cde1cc3d46fd1cb2.

## Security and release boundary
GitHub comparison against the production baseline at the tested revision showed exactly six added files (academic/phase_a sources, tests and documentation, roadmap and isolated CI workflow); no existing production source, configuration, dependency or model file changed. Main production model blob remains 4c850fd5c7339b38c6c7a6bd202557a3c0277c86. No merges, deployment, production requests or database mutations performed.

GitHub Actions has not reported any run for the Phase A branch despite its explicit branch trigger; therefore remote CI, Python 3.11 workflow execution and whole-application regression/dependency checks are NOT claimed as passed. Exact-source offline phase-specific acceptance is passed. Whole-application CI and integrated FST/classifier parity remain gates before release. The FST covers a bounded conservative lexical vocabulary, not every historical regex rule or Roman Urdu expression; it is not a classifier, HTML sanitizer or personal-data redactor. Security checks are scoped to this pure module, not a penetration test or proof of universal absence of vulnerabilities.

Decision: Phase A offline functional/formal/security acceptance passed. Ready for Phase B isolated development. Phase B–E and final integration/release approval remain outstanding.

## Subsequent remote verification (supersedes earlier pending CI status)
GitHub Actions run 47904231859 at d0c17fb8813e887751c6a59a063165a1ac5702fb passed all 19 tests, static screening and evidence generation; application regression run 47904156653 passed on retry. Original offline record above retained for provenance. See EVIDENCE_MANIFEST.json for the recorded remote results.
