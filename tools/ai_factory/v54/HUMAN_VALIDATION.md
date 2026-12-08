# Independent validation protocol (not yet performed)

Recruit native Roman Urdu speakers familiar with Karachi municipal complaints. Collect at least 1,000 independently authored, fictional or de-identified complaints; no real names, addresses, phone numbers, or account IDs. Include six departments, single and dual issues, negation, historical/resolved faults, consequences, contradictory reports, vague and out-of-scope cases, and three or more independent departments.

Authors should not see training templates or model predictions. Two annotators independently label department(s), review requirement, and active issue spans, then adjudicate disagreements with a third reviewer. Preserve author-group partitions and annotation provenance. Freeze and hash the adjudicated file before evaluating the selected candidate. Do not train on it. Store exact text and annotation provenance in a restricted repository or artifact; publish aggregate metrics only.

Suggested JSONL schema: id, anonymous_author_group, text, expected, review, bucket, spans, annotator_1, annotator_2, adjudication, consent_or_fictional_source.

No independent human examples are claimed by V54. The guardian cannot approve production until that evidence exists.
