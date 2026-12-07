# Academic completion roadmap — Awaaz-e-Awam

Source: university project brief for Urdu Complaint Classifier supplied by the project collaborator. The brief requests a Roman-Urdu normaliser as a minimised finite-state transducer with a recogniser, a multi-process service profiled under three loads, predicted and benchmarked inference cost and architecture simulator, documented small network with address plan and packet captures, and deployment note/hand-over.

The collaborator reports that the instructor approved an alternative to collecting unavailable public-post data. Record that permission and confirm its precise scope with the instructor; no invented human annotations, posts, signatures, or official adoption claims.

| Phase | Scope | Gate |
|---|---|---|
| A | Formal finite-state normaliser, minimisation, recogniser | Exhaustive equivalence, minimality, unit/fuzz/security tests, evidence |
| B | Multi-process classifier service and three-load profiling | Real independent worker PIDs, end-to-end actual inference, bounded load, security and parity |
| C | Inference cost prediction, real benchmark and architecture simulator | Specify course simulator; measured vs predicted results and honest limitations |
| D | Network address plan and real packet captures | Controlled lab topology, capture only authorized synthetic traffic, repeatable evidence |
| E | Academic documentation and handover | Reconcile original brief/rubric; actual submission/receipt separately verified |

All phases remain isolated from production until completed and tested. Do not merge/deploy merely because CI completes. No claim of universal bug-free/security perfection. Final gate includes full regression suite, security review, end-to-end integration, rollback, explicit release approval. No database writes, production changes, or real citizen data in phase-specific tests.

Current phase: A verified (runs 47904231859, 47904156653); B verified (runs 47909325930, 47909325957: 1440 requests, zero errors and zero parity mismatches, 1038 application tests passed, one skipped). C implementation in isolation; see academic/phase_c/README.md and CI for observed verification. Cachegrind selected provisionally; confirm course simulator. D–E not started. Preserve existing trained production model and website. Existing research candidates remain separate.
