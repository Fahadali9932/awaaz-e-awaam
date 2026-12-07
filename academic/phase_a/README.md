# Phase A: formal Roman Urdu automata

This module implements a deterministic subsequential transducer (FST) over lowercase ASCII lexicon tokens, case folding on input. The formal domain is the finite set of accepted spellings, including fixed fused forms. Outputs may contain spaces. Unknown strings are rejected by the token recogniser and passed through by the text adapter. This is a conservative academic implementation, not a drop-in replacement for every legacy regex normalisation rule.

## Construction and proof
Build an acyclic trie with a final output for each known spelling. Compute each state's longest common output prefix in reverse topological order; push that prefix to incoming arcs (or the initial output for the root). Subtract it from the residual final output and arcs. Merge identical residual states by the signature (final output, sorted input/output/destination transitions). Acyclicity and deterministic arcs hold by construction. Canonical residual functions are distinct: the test suite enumerates every accepted suffix and its residual output from every state, checks that its output common prefix is empty, and checks pairwise distinct residual functions. This proves minimality of the canonical subsequential representation for the finite mapping, and exact equivalence of all accepted input/output pairs to the unminimised trie. The separate recogniser uses the same construction with empty outputs (acceptance rather than normalisation); the partial DFA has an implicit rejecting sink if a total DFA is required.

For an input of n characters, scanning has bounded alphabet and lexicon token length, so runtime is O(n) with a fixed machine. Whitespace, punctuation, unknown text, non-ASCII chunks and protected chunks with digits, URL/path markers or handles are left alone, except for explicitly accepted ASCII standalone tokens. This wrapper is not a claim that the full historical regex pipeline has been formally minimised. It composes a token boundary adapter with the minimized lexical transducer. Avoid aggressive synonyms and ambiguous abbreviations to preserve meaning. Names identical to known words cannot always be distinguished: this is not PII detection.

## Security scope
Pure function, immutable runtime machines, no external dependencies, files, network, shell, dynamic evaluation or database in the normaliser. 8192-character and 32768-byte limit; reject disallowed control/format/surrogate characters; preserve unrecognised Unicode chunks. Bounded matching, no user-controlled regex, explicit token boundaries. Raw HTML, SQL and shell-like strings remain inert *within this module*; the caller must still escape/parameterize them, perform privacy redaction, enforce API authorization and validate inputs. Do not log real citizen inputs. No claim of penetration-test certification.

## Run
From repository root:
```
python -m unittest discover -s academic/phase_a -p 'test_*.py' -v
python academic/phase_a/evidence.py /tmp/phase-a-evidence
```
Artifacts: before/after full transition tables JSON, DOT state graphs, summary JSON with state counts, lexicon hash, exhaustive equivalence and synthetic examples. No actual citizen data. CI verifies original application trees unchanged. Existing full repository CI is an additional regression gate. Phase B will integrate this normaliser into the isolated multi-process service and measure classification parity; production is not changed by this module.
