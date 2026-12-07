# Requirements traceability and acceptance

Based on the project brief as recorded in ROADMAP.md, not an independently verified marking rubric.

| Requirement | Evidence | Disposition |
|---|---|---|
| Roman Urdu classifier and six categories | Frozen artifact, source engine, historical ML reports | Implemented |
| Public corpus of 2,000, collection/freeze/hand labelling/double-labelled sample | Historical provenance; reported instructor exception | Alternative corpus used; precise exception and original freeze not independently verified |
| Privacy before storage | Historical privacy audit and app security tests | Pattern screening evidence; no absolute guarantee |
| Baselines and error analysis | docs/ml/00, 04, 05; isolated research history | Historical evidence; real-world accuracy unproven |
| FST normaliser | academic/phase_a, workflow 47904231859 | Verified bounded lexical FST |
| Minimisation and recogniser | Same; exhaustive finite-language proof | Verified |
| Multi-process service | academic/phase_b, workflow 47909325930 | Verified isolated service |
| Three-load profiling | Same; 1/8/24 clients, 1/4 workers | Verified |
| Predicted and measured inference cost | academic/phase_c, workflow 47911430398 | Verified source cost and timings |
| Architecture simulator | Same; Cachegrind | Verified selected simulator; confirm course requirement |
| Small network/address plan | academic/phase_d, workflow 47915766951 | Verified isolated lab |
| Packet captures | Same; genuine encrypted PCAP, hash in manifest | Verified |
| Running service | Existing live site and lab service | Separate scopes; not claimed new live deployment |
| Deployment note | DEPLOYMENT_AND_HANDOVER.md | Prepared |
| Handover to specified departments | Handover checklist in same document | Delivery and receipt pending; no official adoption claim |
| Final integrated regression | Phase E workflow | Pending observed run result |

Decision: academic implementation evidence complete for A–D; final package verification and user approval required before any release. Instructor exception, simulator/rubric and actual receipt are external confirmations, not software bugs.
