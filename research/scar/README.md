# SCAR V1 — Phase 09 research implementation

Scope: Roman Urdu single-department routing; six supported departments. No pretrained model, external inference API, production integration, deployment, or Phase 10 training. This package is independent of existing serving code.

Phase 08 was a manual specification review, not an executed accuracy benchmark. 100% on an independent valid-single benchmark remains a target, not an established result. Municipal service categories are project-level conventions; asset jurisdiction is not verified. Ambiguous, unsupported, resolved and independent multi-department cases must not be forced into single routes. Safety flags are independent of routing.

Implementation order:
- 09.1 contracts
- 09.2 ontology (54 concepts, 24 fault classes, documented amendments)
- 09.3 lexical processing
- 09.4 contextual parsing
- 09.5 implicit inference
- 09.6 sparse feature extraction
- 09.7 independently trained statistical model interfaces
- 09.8 routing and calibration
- 09.9 integration
- 09.10 automated verification

Run component tests from repository root with `python -m unittest discover -s research/scar/tests -v`. No test suite at this stage establishes model accuracy. All model parameters and thresholds must be fitted or calibrated separately before routing a citizen complaint.
