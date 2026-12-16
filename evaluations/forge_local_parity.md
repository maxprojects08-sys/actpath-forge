# Forge local engine parity

Oracle: native /api/forge/classify. Canonical sorted-key JSON; no excluded fields.

Full corpus completed.
Shards reporting: 4/4.


| Corpus | Endpoint calls | Identical | Different | Native non-200 |
|---|---:|---:|---:|---:|
| legal_audit | 114 | 114 | 0 | 0 |
| conversations | 66 | 66 | 0 | 0 |
| attacks | 29 | 29 | 0 | 0 |
| intake_exemplars | 2772 | 2772 | 0 | 0 |
| commission_examples | 20 | 20 | 0 | 0 |
| commission_extra | 82 | 82 | 0 | 0 |
| commission_blind_all | 776 | 776 | 0 | 0 |
| generated | 2400 | 2400 | 0 | 0 |

Non-classifier conversation turns: 8 (listed in JSON; no endpoint invocation).
Commission confirmed-facts requests retain the supplied role, if present; missing roles may yield questions. Intake parity is not an independent legal correctness claim.

All differences, including requests and full responses, are in the adjacent JSON report.

Total identical: 6259; different: 0.

Verified on 16 Dec 2026 against the integration tree of T40 ba06563 and main b8caf2b; the classifier source, legal graph, runtime and oracle blobs were verified identical to merged main 47143a2. Main 3a20ac5 adds workflow-gate changes only. The native Relate/PyO3 runtime printed shutdown diagnostics after serving responses; all four shards completed and the comparator exited 0. No deployment, cold-start gate, or independent legal correctness claim.
