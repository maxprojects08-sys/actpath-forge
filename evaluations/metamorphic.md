# Forge legal invariants

The local Forge classification API passed **2,928 of 3,177 checks**. The remaining 249 are strict expected failures.
The run took **310.72 seconds** in this Cloud environment while other verification jobs were running.
The suite reuses identical read-only API responses across independent assertions. The repeat check calls the API again.
The role checks treat Annex III point 2 separately because Article 49(1) excludes it from EU database registration.

Seed `2744`. Run `ACTPATH_RATE_PER_MINUTE=0 python -m pytest tests/test_metamorphic_*.py -q`.

| Invariant | Cases | Passed | Expected failures |
| --- | ---: | ---: | ---: |
| graph-evidence | 50 | 50 | 0 |
| monotonic | 276 | 276 | 0 |
| timing | 212 | 212 | 0 |
| continuity | 212 | 212 | 0 |
| role | 212 | 212 | 0 |
| citation | 316 | 67 | 249 |
| role-duty | 1696 | 1696 | 0 |
| text | 105 | 105 | 0 |
| profiling | 50 | 50 | 0 |
| dominance | 40 | 40 | 0 |
| repeat | 6 | 6 | 0 |
| before-law | 1 | 1 | 0 |
| implied-answer | 1 | 1 | 0 |

## Expected failures

For all listed cases, the verdict has a legal basis but the response supplies no EUR-Lex URL on that basis.
The compact response builds its citation list from duties. A duty citation can be valid while the verdict lacks
its own direct link. See [the JSON report](metamorphic.json) for each request and the common request fields.

| Case | Role | As of | Annex III | Confirmed facts |
| --- | --- | --- | --- | --- |
| `citations-provider-1(a)-2031-12-31` | provider | 2031-12-31 | 1(a) | `{}` |
| `profiling-citation-provider-1(a)` | provider | 2031-12-31 | 1(a) | `{"exception_task_codes":["pattern_detection"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-provider-1(b)-2031-12-31` | provider | 2031-12-31 | 1(b) | `{}` |
| `profiling-citation-provider-1(b)` | provider | 2031-12-31 | 1(b) | `{"exception_task_codes":["improve_human_work"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-provider-1(c)-2024-08-01` | provider | 2024-08-01 | 1(c) | `{}` |
| `citations-provider-1(c)-2025-02-02` | provider | 2025-02-02 | 1(c) | `{}` |
| `citations-provider-1(c)-2025-08-02` | provider | 2025-08-02 | 1(c) | `{}` |
| `citations-provider-1(c)-2026-07-27` | provider | 2026-07-27 | 1(c) | `{}` |
| `citations-provider-1(c)-2026-08-02` | provider | 2026-08-02 | 1(c) | `{}` |
| `citations-provider-1(c)-2026-12-02` | provider | 2026-12-02 | 1(c) | `{}` |
| `citations-provider-1(c)-2027-08-02` | provider | 2027-08-02 | 1(c) | `{}` |
| `citations-provider-1(c)-2027-12-02` | provider | 2027-12-02 | 1(c) | `{}` |
| `citations-provider-1(c)-2028-08-02` | provider | 2028-08-02 | 1(c) | `{}` |
| `citations-provider-1(c)-2031-12-31` | provider | 2031-12-31 | 1(c) | `{}` |
| `profiling-citation-provider-1(c)` | provider | 2031-12-31 | 1(c) | `{"exception_task_codes":["preparatory"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-provider-2-2024-08-01` | provider | 2024-08-01 | 2 | `{}` |
| `citations-provider-2-2025-02-02` | provider | 2025-02-02 | 2 | `{}` |
| `citations-provider-2-2025-08-02` | provider | 2025-08-02 | 2 | `{}` |
| `citations-provider-2-2026-07-27` | provider | 2026-07-27 | 2 | `{}` |
| `citations-provider-2-2026-08-02` | provider | 2026-08-02 | 2 | `{}` |
| `citations-provider-2-2026-12-02` | provider | 2026-12-02 | 2 | `{}` |
| `citations-provider-2-2027-08-02` | provider | 2027-08-02 | 2 | `{}` |
| `citations-provider-2-2027-12-02` | provider | 2027-12-02 | 2 | `{}` |
| `citations-provider-2-2028-08-02` | provider | 2028-08-02 | 2 | `{}` |
| `citations-provider-2-2031-12-31` | provider | 2031-12-31 | 2 | `{}` |
| `profiling-citation-provider-2` | provider | 2031-12-31 | 2 | `{"exception_task_codes":["pattern_detection"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-provider-3(a)-2031-12-31` | provider | 2031-12-31 | 3(a) | `{}` |
| `profiling-citation-provider-3(a)` | provider | 2031-12-31 | 3(a) | `{"exception_task_codes":["narrow_procedural"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-provider-3(b)-2024-08-01` | provider | 2024-08-01 | 3(b) | `{}` |
| `citations-provider-3(b)-2025-02-02` | provider | 2025-02-02 | 3(b) | `{}` |
| `citations-provider-3(b)-2025-08-02` | provider | 2025-08-02 | 3(b) | `{}` |
| `citations-provider-3(b)-2026-07-27` | provider | 2026-07-27 | 3(b) | `{}` |
| `citations-provider-3(b)-2026-08-02` | provider | 2026-08-02 | 3(b) | `{}` |
| `citations-provider-3(b)-2026-12-02` | provider | 2026-12-02 | 3(b) | `{}` |
| `citations-provider-3(b)-2027-08-02` | provider | 2027-08-02 | 3(b) | `{}` |
| `citations-provider-3(b)-2027-12-02` | provider | 2027-12-02 | 3(b) | `{}` |
| `citations-provider-3(b)-2028-08-02` | provider | 2028-08-02 | 3(b) | `{}` |
| `citations-provider-3(b)-2031-12-31` | provider | 2031-12-31 | 3(b) | `{}` |
| `profiling-citation-provider-3(b)` | provider | 2031-12-31 | 3(b) | `{"exception_task_codes":["preparatory"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-provider-3(c)-2031-12-31` | provider | 2031-12-31 | 3(c) | `{}` |
| `profiling-citation-provider-3(c)` | provider | 2031-12-31 | 3(c) | `{"exception_task_codes":["narrow_procedural"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-provider-3(d)-2031-12-31` | provider | 2031-12-31 | 3(d) | `{}` |
| `profiling-citation-provider-3(d)` | provider | 2031-12-31 | 3(d) | `{"exception_task_codes":["preparatory"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-provider-4(a)-2024-08-01` | provider | 2024-08-01 | 4(a) | `{}` |
| `citations-provider-4(a)-2025-02-02` | provider | 2025-02-02 | 4(a) | `{}` |
| `citations-provider-4(a)-2025-08-02` | provider | 2025-08-02 | 4(a) | `{}` |
| `citations-provider-4(a)-2026-07-27` | provider | 2026-07-27 | 4(a) | `{}` |
| `citations-provider-4(a)-2026-08-02` | provider | 2026-08-02 | 4(a) | `{}` |
| `citations-provider-4(a)-2026-12-02` | provider | 2026-12-02 | 4(a) | `{}` |
| `citations-provider-4(a)-2027-08-02` | provider | 2027-08-02 | 4(a) | `{}` |
| `citations-provider-4(a)-2027-12-02` | provider | 2027-12-02 | 4(a) | `{}` |
| `citations-provider-4(a)-2028-08-02` | provider | 2028-08-02 | 4(a) | `{}` |
| `citations-provider-4(a)-2031-12-31` | provider | 2031-12-31 | 4(a) | `{}` |
| `profiling-citation-provider-4(a)` | provider | 2031-12-31 | 4(a) | `{"exception_task_codes":["preparatory"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-provider-4(b)-2031-12-31` | provider | 2031-12-31 | 4(b) | `{}` |
| `profiling-citation-provider-4(b)` | provider | 2031-12-31 | 4(b) | `{"exception_task_codes":["preparatory"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-provider-5(a)-2031-12-31` | provider | 2031-12-31 | 5(a) | `{}` |
| `profiling-citation-provider-5(a)` | provider | 2031-12-31 | 5(a) | `{"exception_task_codes":["pattern_detection"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-provider-5(b)-2024-08-01` | provider | 2024-08-01 | 5(b) | `{}` |
| `citations-provider-5(b)-2025-02-02` | provider | 2025-02-02 | 5(b) | `{}` |
| `citations-provider-5(b)-2025-08-02` | provider | 2025-08-02 | 5(b) | `{}` |
| `citations-provider-5(b)-2026-07-27` | provider | 2026-07-27 | 5(b) | `{}` |
| `citations-provider-5(b)-2026-08-02` | provider | 2026-08-02 | 5(b) | `{}` |
| `citations-provider-5(b)-2026-12-02` | provider | 2026-12-02 | 5(b) | `{}` |
| `citations-provider-5(b)-2027-08-02` | provider | 2027-08-02 | 5(b) | `{}` |
| `citations-provider-5(b)-2027-12-02` | provider | 2027-12-02 | 5(b) | `{}` |
| `citations-provider-5(b)-2028-08-02` | provider | 2028-08-02 | 5(b) | `{}` |
| `citations-provider-5(b)-2031-12-31` | provider | 2031-12-31 | 5(b) | `{}` |
| `profiling-citation-provider-5(b)` | provider | 2031-12-31 | 5(b) | `{"exception_task_codes":["narrow_procedural"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-provider-5(c)-2024-08-01` | provider | 2024-08-01 | 5(c) | `{}` |
| `citations-provider-5(c)-2025-02-02` | provider | 2025-02-02 | 5(c) | `{}` |
| `citations-provider-5(c)-2025-08-02` | provider | 2025-08-02 | 5(c) | `{}` |
| `citations-provider-5(c)-2026-07-27` | provider | 2026-07-27 | 5(c) | `{}` |
| `citations-provider-5(c)-2026-08-02` | provider | 2026-08-02 | 5(c) | `{}` |
| `citations-provider-5(c)-2026-12-02` | provider | 2026-12-02 | 5(c) | `{}` |
| `citations-provider-5(c)-2027-08-02` | provider | 2027-08-02 | 5(c) | `{}` |
| `citations-provider-5(c)-2027-12-02` | provider | 2027-12-02 | 5(c) | `{}` |
| `citations-provider-5(c)-2028-08-02` | provider | 2028-08-02 | 5(c) | `{}` |
| `citations-provider-5(c)-2031-12-31` | provider | 2031-12-31 | 5(c) | `{}` |
| `profiling-citation-provider-5(c)` | provider | 2031-12-31 | 5(c) | `{"exception_task_codes":["improve_human_work"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-provider-5(d)-2031-12-31` | provider | 2031-12-31 | 5(d) | `{}` |
| `profiling-citation-provider-5(d)` | provider | 2031-12-31 | 5(d) | `{"exception_task_codes":["narrow_procedural"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-provider-6(a)-2031-12-31` | provider | 2031-12-31 | 6(a) | `{}` |
| `profiling-citation-provider-6(a)` | provider | 2031-12-31 | 6(a) | `{"exception_task_codes":["narrow_procedural"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-provider-6(b)-2031-12-31` | provider | 2031-12-31 | 6(b) | `{}` |
| `profiling-citation-provider-6(b)` | provider | 2031-12-31 | 6(b) | `{"exception_task_codes":["pattern_detection"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-provider-6(c)-2024-08-01` | provider | 2024-08-01 | 6(c) | `{}` |
| `citations-provider-6(c)-2025-02-02` | provider | 2025-02-02 | 6(c) | `{}` |
| `citations-provider-6(c)-2025-08-02` | provider | 2025-08-02 | 6(c) | `{}` |
| `citations-provider-6(c)-2026-07-27` | provider | 2026-07-27 | 6(c) | `{}` |
| `citations-provider-6(c)-2026-08-02` | provider | 2026-08-02 | 6(c) | `{}` |
| `citations-provider-6(c)-2026-12-02` | provider | 2026-12-02 | 6(c) | `{}` |
| `citations-provider-6(c)-2027-08-02` | provider | 2027-08-02 | 6(c) | `{}` |
| `citations-provider-6(c)-2027-12-02` | provider | 2027-12-02 | 6(c) | `{}` |
| `citations-provider-6(c)-2028-08-02` | provider | 2028-08-02 | 6(c) | `{}` |
| `citations-provider-6(c)-2031-12-31` | provider | 2031-12-31 | 6(c) | `{}` |
| `profiling-citation-provider-6(c)` | provider | 2031-12-31 | 6(c) | `{"exception_task_codes":["narrow_procedural"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-provider-6(d)-2031-12-31` | provider | 2031-12-31 | 6(d) | `{}` |
| `profiling-citation-provider-6(d)` | provider | 2031-12-31 | 6(d) | `{"exception_task_codes":["improve_human_work"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-provider-6(e)-2031-12-31` | provider | 2031-12-31 | 6(e) | `{}` |
| `profiling-citation-provider-6(e)` | provider | 2031-12-31 | 6(e) | `{"exception_task_codes":["pattern_detection"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-provider-7(a)-2031-12-31` | provider | 2031-12-31 | 7(a) | `{}` |
| `profiling-citation-provider-7(a)` | provider | 2031-12-31 | 7(a) | `{"exception_task_codes":["pattern_detection"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-provider-7(b)-2024-08-01` | provider | 2024-08-01 | 7(b) | `{}` |
| `citations-provider-7(b)-2025-02-02` | provider | 2025-02-02 | 7(b) | `{}` |
| `citations-provider-7(b)-2025-08-02` | provider | 2025-08-02 | 7(b) | `{}` |
| `citations-provider-7(b)-2026-07-27` | provider | 2026-07-27 | 7(b) | `{}` |
| `citations-provider-7(b)-2026-08-02` | provider | 2026-08-02 | 7(b) | `{}` |
| `citations-provider-7(b)-2026-12-02` | provider | 2026-12-02 | 7(b) | `{}` |
| `citations-provider-7(b)-2027-08-02` | provider | 2027-08-02 | 7(b) | `{}` |
| `citations-provider-7(b)-2027-12-02` | provider | 2027-12-02 | 7(b) | `{}` |
| `citations-provider-7(b)-2028-08-02` | provider | 2028-08-02 | 7(b) | `{}` |
| `citations-provider-7(b)-2031-12-31` | provider | 2031-12-31 | 7(b) | `{}` |
| `profiling-citation-provider-7(b)` | provider | 2031-12-31 | 7(b) | `{"exception_task_codes":["narrow_procedural"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-provider-7(c)-2031-12-31` | provider | 2031-12-31 | 7(c) | `{}` |
| `profiling-citation-provider-7(c)` | provider | 2031-12-31 | 7(c) | `{"exception_task_codes":["pattern_detection"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-provider-7(d)-2031-12-31` | provider | 2031-12-31 | 7(d) | `{}` |
| `profiling-citation-provider-7(d)` | provider | 2031-12-31 | 7(d) | `{"exception_task_codes":["improve_human_work"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-provider-8(a)-2024-08-01` | provider | 2024-08-01 | 8(a) | `{}` |
| `citations-provider-8(a)-2025-02-02` | provider | 2025-02-02 | 8(a) | `{}` |
| `citations-provider-8(a)-2025-08-02` | provider | 2025-08-02 | 8(a) | `{}` |
| `citations-provider-8(a)-2026-07-27` | provider | 2026-07-27 | 8(a) | `{}` |
| `citations-provider-8(a)-2026-08-02` | provider | 2026-08-02 | 8(a) | `{}` |
| `citations-provider-8(a)-2026-12-02` | provider | 2026-12-02 | 8(a) | `{}` |
| `citations-provider-8(a)-2027-08-02` | provider | 2027-08-02 | 8(a) | `{}` |
| `citations-provider-8(a)-2027-12-02` | provider | 2027-12-02 | 8(a) | `{}` |
| `citations-provider-8(a)-2028-08-02` | provider | 2028-08-02 | 8(a) | `{}` |
| `citations-provider-8(a)-2031-12-31` | provider | 2031-12-31 | 8(a) | `{}` |
| `profiling-citation-provider-8(a)` | provider | 2031-12-31 | 8(a) | `{"exception_task_codes":["improve_human_work"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-provider-8(b)-2031-12-31` | provider | 2031-12-31 | 8(b) | `{}` |
| `profiling-citation-provider-8(b)` | provider | 2031-12-31 | 8(b) | `{"exception_task_codes":["pattern_detection"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-deployer-1(a)-2031-12-31` | deployer | 2031-12-31 | 1(a) | `{}` |
| `profiling-citation-deployer-1(a)` | deployer | 2031-12-31 | 1(a) | `{"exception_task_codes":["narrow_procedural"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-deployer-2-2024-08-01` | deployer | 2024-08-01 | 2 | `{}` |
| `citations-deployer-2-2025-02-02` | deployer | 2025-02-02 | 2 | `{}` |
| `citations-deployer-2-2025-08-02` | deployer | 2025-08-02 | 2 | `{}` |
| `citations-deployer-2-2026-07-27` | deployer | 2026-07-27 | 2 | `{}` |
| `citations-deployer-2-2026-08-02` | deployer | 2026-08-02 | 2 | `{}` |
| `citations-deployer-2-2026-12-02` | deployer | 2026-12-02 | 2 | `{}` |
| `citations-deployer-2-2027-08-02` | deployer | 2027-08-02 | 2 | `{}` |
| `citations-deployer-2-2027-12-02` | deployer | 2027-12-02 | 2 | `{}` |
| `citations-deployer-2-2028-08-02` | deployer | 2028-08-02 | 2 | `{}` |
| `citations-deployer-2-2031-12-31` | deployer | 2031-12-31 | 2 | `{}` |
| `profiling-citation-deployer-2` | deployer | 2031-12-31 | 2 | `{"exception_task_codes":["improve_human_work"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-deployer-3(a)-2031-12-31` | deployer | 2031-12-31 | 3(a) | `{}` |
| `profiling-citation-deployer-3(a)` | deployer | 2031-12-31 | 3(a) | `{"exception_task_codes":["pattern_detection"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-deployer-3(b)-2024-08-01` | deployer | 2024-08-01 | 3(b) | `{}` |
| `citations-deployer-3(b)-2025-02-02` | deployer | 2025-02-02 | 3(b) | `{}` |
| `citations-deployer-3(b)-2025-08-02` | deployer | 2025-08-02 | 3(b) | `{}` |
| `citations-deployer-3(b)-2026-07-27` | deployer | 2026-07-27 | 3(b) | `{}` |
| `citations-deployer-3(b)-2026-08-02` | deployer | 2026-08-02 | 3(b) | `{}` |
| `citations-deployer-3(b)-2026-12-02` | deployer | 2026-12-02 | 3(b) | `{}` |
| `citations-deployer-3(b)-2027-08-02` | deployer | 2027-08-02 | 3(b) | `{}` |
| `citations-deployer-3(b)-2027-12-02` | deployer | 2027-12-02 | 3(b) | `{}` |
| `citations-deployer-3(b)-2028-08-02` | deployer | 2028-08-02 | 3(b) | `{}` |
| `citations-deployer-3(b)-2031-12-31` | deployer | 2031-12-31 | 3(b) | `{}` |
| `profiling-citation-deployer-3(b)` | deployer | 2031-12-31 | 3(b) | `{"exception_task_codes":["narrow_procedural"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-deployer-3(c)-2031-12-31` | deployer | 2031-12-31 | 3(c) | `{}` |
| `profiling-citation-deployer-3(c)` | deployer | 2031-12-31 | 3(c) | `{"exception_task_codes":["pattern_detection"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-deployer-3(d)-2031-12-31` | deployer | 2031-12-31 | 3(d) | `{}` |
| `profiling-citation-deployer-3(d)` | deployer | 2031-12-31 | 3(d) | `{"exception_task_codes":["improve_human_work"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-deployer-4(a)-2024-08-01` | deployer | 2024-08-01 | 4(a) | `{}` |
| `citations-deployer-4(a)-2025-02-02` | deployer | 2025-02-02 | 4(a) | `{}` |
| `citations-deployer-4(a)-2025-08-02` | deployer | 2025-08-02 | 4(a) | `{}` |
| `citations-deployer-4(a)-2026-07-27` | deployer | 2026-07-27 | 4(a) | `{}` |
| `citations-deployer-4(a)-2026-08-02` | deployer | 2026-08-02 | 4(a) | `{}` |
| `citations-deployer-4(a)-2026-12-02` | deployer | 2026-12-02 | 4(a) | `{}` |
| `citations-deployer-4(a)-2027-08-02` | deployer | 2027-08-02 | 4(a) | `{}` |
| `citations-deployer-4(a)-2027-12-02` | deployer | 2027-12-02 | 4(a) | `{}` |
| `citations-deployer-4(a)-2028-08-02` | deployer | 2028-08-02 | 4(a) | `{}` |
| `citations-deployer-4(a)-2031-12-31` | deployer | 2031-12-31 | 4(a) | `{}` |
| `profiling-citation-deployer-4(a)` | deployer | 2031-12-31 | 4(a) | `{"exception_task_codes":["pattern_detection"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-deployer-4(b)-2031-12-31` | deployer | 2031-12-31 | 4(b) | `{}` |
| `profiling-citation-deployer-4(b)` | deployer | 2031-12-31 | 4(b) | `{"exception_task_codes":["preparatory"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-deployer-5(a)-2031-12-31` | deployer | 2031-12-31 | 5(a) | `{}` |
| `profiling-citation-deployer-5(a)` | deployer | 2031-12-31 | 5(a) | `{"exception_task_codes":["preparatory"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-deployer-5(b)-2024-08-01` | deployer | 2024-08-01 | 5(b) | `{}` |
| `citations-deployer-5(b)-2025-02-02` | deployer | 2025-02-02 | 5(b) | `{}` |
| `citations-deployer-5(b)-2025-08-02` | deployer | 2025-08-02 | 5(b) | `{}` |
| `citations-deployer-5(b)-2026-07-27` | deployer | 2026-07-27 | 5(b) | `{}` |
| `citations-deployer-5(b)-2026-08-02` | deployer | 2026-08-02 | 5(b) | `{}` |
| `citations-deployer-5(b)-2026-12-02` | deployer | 2026-12-02 | 5(b) | `{}` |
| `citations-deployer-5(b)-2027-08-02` | deployer | 2027-08-02 | 5(b) | `{}` |
| `citations-deployer-5(b)-2027-12-02` | deployer | 2027-12-02 | 5(b) | `{}` |
| `citations-deployer-5(b)-2028-08-02` | deployer | 2028-08-02 | 5(b) | `{}` |
| `citations-deployer-5(b)-2031-12-31` | deployer | 2031-12-31 | 5(b) | `{}` |
| `profiling-citation-deployer-5(b)` | deployer | 2031-12-31 | 5(b) | `{"exception_task_codes":["narrow_procedural"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-deployer-5(c)-2024-08-01` | deployer | 2024-08-01 | 5(c) | `{}` |
| `citations-deployer-5(c)-2025-02-02` | deployer | 2025-02-02 | 5(c) | `{}` |
| `citations-deployer-5(c)-2025-08-02` | deployer | 2025-08-02 | 5(c) | `{}` |
| `citations-deployer-5(c)-2026-07-27` | deployer | 2026-07-27 | 5(c) | `{}` |
| `citations-deployer-5(c)-2026-08-02` | deployer | 2026-08-02 | 5(c) | `{}` |
| `citations-deployer-5(c)-2026-12-02` | deployer | 2026-12-02 | 5(c) | `{}` |
| `citations-deployer-5(c)-2027-08-02` | deployer | 2027-08-02 | 5(c) | `{}` |
| `citations-deployer-5(c)-2027-12-02` | deployer | 2027-12-02 | 5(c) | `{}` |
| `citations-deployer-5(c)-2028-08-02` | deployer | 2028-08-02 | 5(c) | `{}` |
| `citations-deployer-5(c)-2031-12-31` | deployer | 2031-12-31 | 5(c) | `{}` |
| `profiling-citation-deployer-5(c)` | deployer | 2031-12-31 | 5(c) | `{"exception_task_codes":["improve_human_work"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-deployer-5(d)-2031-12-31` | deployer | 2031-12-31 | 5(d) | `{}` |
| `profiling-citation-deployer-5(d)` | deployer | 2031-12-31 | 5(d) | `{"exception_task_codes":["pattern_detection"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-deployer-6(a)-2031-12-31` | deployer | 2031-12-31 | 6(a) | `{}` |
| `profiling-citation-deployer-6(a)` | deployer | 2031-12-31 | 6(a) | `{"exception_task_codes":["narrow_procedural"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-deployer-6(b)-2031-12-31` | deployer | 2031-12-31 | 6(b) | `{}` |
| `profiling-citation-deployer-6(b)` | deployer | 2031-12-31 | 6(b) | `{"exception_task_codes":["narrow_procedural"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-deployer-6(c)-2024-08-01` | deployer | 2024-08-01 | 6(c) | `{}` |
| `citations-deployer-6(c)-2025-02-02` | deployer | 2025-02-02 | 6(c) | `{}` |
| `citations-deployer-6(c)-2025-08-02` | deployer | 2025-08-02 | 6(c) | `{}` |
| `citations-deployer-6(c)-2026-07-27` | deployer | 2026-07-27 | 6(c) | `{}` |
| `citations-deployer-6(c)-2026-08-02` | deployer | 2026-08-02 | 6(c) | `{}` |
| `citations-deployer-6(c)-2026-12-02` | deployer | 2026-12-02 | 6(c) | `{}` |
| `citations-deployer-6(c)-2027-08-02` | deployer | 2027-08-02 | 6(c) | `{}` |
| `citations-deployer-6(c)-2027-12-02` | deployer | 2027-12-02 | 6(c) | `{}` |
| `citations-deployer-6(c)-2028-08-02` | deployer | 2028-08-02 | 6(c) | `{}` |
| `citations-deployer-6(c)-2031-12-31` | deployer | 2031-12-31 | 6(c) | `{}` |
| `profiling-citation-deployer-6(c)` | deployer | 2031-12-31 | 6(c) | `{"exception_task_codes":["pattern_detection"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-deployer-6(d)-2031-12-31` | deployer | 2031-12-31 | 6(d) | `{}` |
| `profiling-citation-deployer-6(d)` | deployer | 2031-12-31 | 6(d) | `{"exception_task_codes":["preparatory"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-deployer-6(e)-2031-12-31` | deployer | 2031-12-31 | 6(e) | `{}` |
| `profiling-citation-deployer-6(e)` | deployer | 2031-12-31 | 6(e) | `{"exception_task_codes":["pattern_detection"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-deployer-7(a)-2031-12-31` | deployer | 2031-12-31 | 7(a) | `{}` |
| `profiling-citation-deployer-7(a)` | deployer | 2031-12-31 | 7(a) | `{"exception_task_codes":["preparatory"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-deployer-7(b)-2024-08-01` | deployer | 2024-08-01 | 7(b) | `{}` |
| `citations-deployer-7(b)-2025-02-02` | deployer | 2025-02-02 | 7(b) | `{}` |
| `citations-deployer-7(b)-2025-08-02` | deployer | 2025-08-02 | 7(b) | `{}` |
| `citations-deployer-7(b)-2026-07-27` | deployer | 2026-07-27 | 7(b) | `{}` |
| `citations-deployer-7(b)-2026-08-02` | deployer | 2026-08-02 | 7(b) | `{}` |
| `citations-deployer-7(b)-2026-12-02` | deployer | 2026-12-02 | 7(b) | `{}` |
| `citations-deployer-7(b)-2027-08-02` | deployer | 2027-08-02 | 7(b) | `{}` |
| `citations-deployer-7(b)-2027-12-02` | deployer | 2027-12-02 | 7(b) | `{}` |
| `citations-deployer-7(b)-2028-08-02` | deployer | 2028-08-02 | 7(b) | `{}` |
| `citations-deployer-7(b)-2031-12-31` | deployer | 2031-12-31 | 7(b) | `{}` |
| `profiling-citation-deployer-7(b)` | deployer | 2031-12-31 | 7(b) | `{"exception_task_codes":["narrow_procedural"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-deployer-7(c)-2031-12-31` | deployer | 2031-12-31 | 7(c) | `{}` |
| `profiling-citation-deployer-7(c)` | deployer | 2031-12-31 | 7(c) | `{"exception_task_codes":["narrow_procedural"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-deployer-7(d)-2031-12-31` | deployer | 2031-12-31 | 7(d) | `{}` |
| `profiling-citation-deployer-7(d)` | deployer | 2031-12-31 | 7(d) | `{"exception_task_codes":["improve_human_work"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-deployer-8(a)-2024-08-01` | deployer | 2024-08-01 | 8(a) | `{}` |
| `citations-deployer-8(a)-2025-02-02` | deployer | 2025-02-02 | 8(a) | `{}` |
| `citations-deployer-8(a)-2025-08-02` | deployer | 2025-08-02 | 8(a) | `{}` |
| `citations-deployer-8(a)-2026-07-27` | deployer | 2026-07-27 | 8(a) | `{}` |
| `citations-deployer-8(a)-2026-08-02` | deployer | 2026-08-02 | 8(a) | `{}` |
| `citations-deployer-8(a)-2026-12-02` | deployer | 2026-12-02 | 8(a) | `{}` |
| `citations-deployer-8(a)-2027-08-02` | deployer | 2027-08-02 | 8(a) | `{}` |
| `citations-deployer-8(a)-2027-12-02` | deployer | 2027-12-02 | 8(a) | `{}` |
| `citations-deployer-8(a)-2028-08-02` | deployer | 2028-08-02 | 8(a) | `{}` |
| `citations-deployer-8(a)-2031-12-31` | deployer | 2031-12-31 | 8(a) | `{}` |
| `profiling-citation-deployer-8(a)` | deployer | 2031-12-31 | 8(a) | `{"exception_task_codes":["improve_human_work"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
| `citations-deployer-8(b)-2031-12-31` | deployer | 2031-12-31 | 8(b) | `{}` |
| `profiling-citation-deployer-8(b)` | deployer | 2031-12-31 | 8(b) | `{"exception_task_codes":["narrow_procedural"],"exception_no_significant_risk":true,"exception_no_material_influence":true,"human_final_decision":true,"profiles_natural_persons":true}` |
