# Awaaz-e-Awam — academic folio addendum
Greenwich University | Roman Urdu civic complaint classifier | 8 December 2026

This addendum supplements the existing client brief, folio, handover and AI declaration. It does not replace their screenshots, author identification or submission forms. The university brief as recorded in ROADMAP.md is the requirements basis; the separate marking rubric and written instructor approval have not been supplied for verification.

## 1. Project and classifier
The public platform supports citizen complaint intake and tracking, HOD assignment/review and officer handling. The six project labels are KMC (roads/infrastructure), KWSC (water/sewerage), K-Electric (electricity), SSGC (gas), SSWMB (solid waste) and SBCA (building control). Classification uses a trained lightweight word and character TF-IDF model with six linear heads and contextual relation/clarification logic. The lab enforces at most two departments and returns uncertain cases for clarification or review. It does not submit complaints or assign officers. Production artifact: frozen Run004; the frontend and edge model share Git blob 4c850fd5c7339b38c6c7a6bd202557a3c0277c86. Experimental V44–V57 models are not selected for deployment.

### Corpus and evaluation
The historic V9 audit describes 1,545 records, including curated seeds, spelling variants, locality expansions and synthetic complaints; independent source provenance and human annotation are not established here. The collaborator reports instructor permission to use an alternative dataset because public posts were unavailable. Confirm scope (including double labelling and Session 5 freeze) and attach written permission if obtainable. Do not represent synthetic cases as collected public posts or AI labels as independent human annotations. Historic regex PII screening is limited to its documented patterns, not a guarantee of anonymisation. See [provenance](../ml/03_DATASET_PROVENANCE_AND_PRIVACY.md).

The historical V9 report records a locked 233-sample comparison: keyword baseline 63.52% exact match, logistic 86.27%, calibrated SVC 88.41%; macro F1 0.8036, 0.9238, 0.9380 respectively. These are historical reported scores, not current Run004 real-world accuracy. See [historical experiments](../ml/05_MODEL_EXPERIMENTS_AND_METRICS.md), [split audit](../ml/04_SPLIT_LEAKAGE_AUDIT.md) and [baseline gaps](../ml/00_BASELINE_AND_GAPS.md). Independent real-world generalisation remains unproven. Review and clarification are deliberate outcomes; the Phase B/D parity test is agreement with the frozen implementation, not correctness against human labels.

## 2. Automata theory — Phase A
A trie maps 178 accepted spellings to canonical output. Output prefixes are pushed toward the root and equivalent residual-output states are merged. An independent partial DFA recognises the same finite token language (one implicit rejecting sink). Unknown text is passed through. The FST is a conservative lexical transducer, not the entire historical regex normaliser.

| Machine | Before states | After states | Before arcs | After arcs |
|---|---:|---:|---:|---:|
| FST | 575 | 247 | 574 | 397 |
| Recogniser | 575 | 245 | 574 | 395 |

FST reduction 57.04%; DFA reduction 57.39%. Exhaustive output/language equivalence, minimality, 19 tests and 28,000 deterministic fuzz cases passed. Example: "bejli nhi aa rhi" → "bijli nahi aa rahi". Full transition JSON and DOT graphs are in the Phase A artifact. See [implementation](../../academic/phase_a/README.md).

## 3. Operating systems — Phase B
An authenticated loopback HTTP service distributes bounded requests to independent persistent Deno OS processes using a queue and bounded NDJSON IPC. The FST output is evaluated as a shadow, never as the authoritative route. Test protocol: 16 synthetic complaints repeated, 240 requests per condition, six conditions; fresh loopback connections, warmed workers, no external network.

| Processes | Clients | Throughput req/s | p95 ms | CPU % (one core basis) | Peak aggregate RSS MiB |
|---:|---:|---:|---:|---:|---:|
| 1 | 1 | 320.72 | 6.20 | 100.22 | 118.46 |
| 1 | 8 | 378.33 | 23.69 | 121.38 | 123.44 |
| 1 | 24 | 379.35 | 67.41 | 120.13 | 124.27 |
| 4 | 1 | 285.79 | 6.61 | 104.79 | 378.76 |
| 4 | 8 | 731.13 | 16.52 | 298.54 | 390.28 |
| 4 | 24 | 723.10 | 39.14 | 298.28 | 415.55 |

1,440/1,440 successful requests, zero authoritative parity mismatches; nine integration/security tests passed. Four processes increase high-load throughput about 90.6%, but increase memory. RSS may double-count shared pages. Shadow normalization differs on 45/240 requests per condition (18.75%; repeated cases, not general population). Retain original routing; do not activate FST without independent accuracy evidence. This lab process model cannot be assumed suitable for a serverless edge memory limit. See [service and load protocol](../../academic/phase_b/README.md).

## 4. Computer architecture — Phase C
Actual artifact: F=8,657 features and K=6 heads. For Z nonzero features, one raw inference scans FK=51,942 features, executes ZK multiply/add pairs (186–1,446 in the measured examples), six sigmoid calls; numeric coefficient payload 415,536 bytes and feature vector 69,256 bytes. This is source-level cost, not hardware instruction count. Full draft may repeat raw inference for clauses.

On 18 fixed synthetic examples, mean of case medians: feature extraction 0.708 ms, raw kernel 0.032 ms, complete draft 1.843 ms (no HTTP/FST). Native C raw probabilities matched TypeScript to max absolute error 2.78e-17. A runtime predictor fitted on 12 cases and evaluated on six longer cases had MAE 0.002106 ms and MAPE 6.946%. Native timing is not full-draft timing.

Cachegrind native scoring kernel simulation:
| Configuration | L1 data read miss rate | Last-level data read miss rate |
|---|---:|---:|
| D1 32 KiB / LL 256 KiB | 13.004% | 0.359% |
| D1 64 KiB / LL 2 MiB | 9.763% | 0.000% |

365,977 simulated instructions per scoring-kernel call on average, excluding called library functions; not actual CPU cycles or Deno JIT instruction counts. Relative L1 miss-rate reduction ~25%. Native sanitizer and invalid fixture tests passed. Cachegrind is the selected simulator; confirm if course prescribes a different tool. See [method](../../academic/phase_c/README.md).

## 5. Computer networks — Phase D
Actual isolated Linux bridge with veth links and independent namespaces: network 10.77.0.0/24, broadcast 10.77.0.255, server 10.77.0.10:8443, clients 10.77.0.21 and 10.77.0.22, no default route or external uplink. Each client used certificate-validated HTTPS and ephemeral bearer authentication. The Phase B worker pool and handler were reused. No real citizen data was transmitted.

32/32 classification requests, zero parity mismatches, four worker PIDs, 20/20 client security checks. tcpdump captured 720 packets: 4 ARP, 8 ICMP, 708 TCP (52 initial SYN, 44 TLS client hello, 44 TLS server hello, 298 packets containing encrypted TLS records; categories overlap). tshark verified protocol presence and endpoints. Capture screened for token and selected complaint plaintext; no session keys or private key included. PCAP SHA-256 ce6472b0b131f0acb1489617a5d0c4bf4acb139017c48fc6226d7dbfc85770c2. See [address plan and topology](../../academic/phase_d/README.md). The PCAP is encrypted lab traffic, not production traffic.

## 6. Integration, limitations and evidence
All four dedicated workflows and their application regression runs passed. Latest Phase D application regression: 1,038 tests passed, one skipped; 111 suites passed, one skipped; zero vulnerabilities reported by the configured dependency audit, SQL security tests and citizen browser tests passed. These are scoped checks, not universal security assurance or a live authenticated end-to-end test. Existing production source/model preserved. Integrated Phase E verification is a separate gate; see current run, not an assertion that this document itself proves success.

See [evidence manifest](EVIDENCE_MANIFEST.json) and [requirements matrix](REQUIREMENTS_MATRIX.md). Download the original evidence before 7 March 2027 (artifact expiry dates in manifest); use final integrated bundle as additional evidence. No department receipt or university acceptance is claimed.
