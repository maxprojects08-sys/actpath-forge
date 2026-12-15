# Forge legal invariants

The local Forge classification API passed **1,481 of 1,481 checks**. The 249 citation checks that were strict expected failures pass since the verdict's legal basis got EUR-Lex links (15/12).
The run took **388.18 seconds** in this Cloud environment while other verification jobs were running.
The suite reuses identical read-only API responses across independent assertions and runs under the slow marker. The repeat check calls the API again.
The role checks treat Annex III point 2 separately because Article 49(1) excludes it from EU database registration.

Seed `2744`. Run `ACTPATH_RATE_PER_MINUTE=0 python -m pytest -m slow tests/test_metamorphic_*.py -q`.

| Invariant | Cases | Passed | Expected failures |
| --- | ---: | ---: | ---: |
| graph-evidence | 50 | 50 | 0 |
| monotonic | 276 | 276 | 0 |
| timing | 212 | 212 | 0 |
| continuity | 212 | 212 | 0 |
| role | 212 | 212 | 0 |
| citation | 316 | 316 | 0 |
| text | 105 | 105 | 0 |
| profiling | 50 | 50 | 0 |
| dominance | 40 | 40 | 0 |
| repeat | 6 | 6 | 0 |
| before-law | 1 | 1 | 0 |
| implied-answer | 1 | 1 | 0 |

## Expected failures

None. The 249 earlier failures were one product gap: the verdict's own legal basis (Article 6(2) and the deciding
Annex III point) had no EUR-Lex link in the compact response. `api/forge.py` now links each legal-basis entry of the
AI Act (articles to `#art_N`, annexes to `#anx_N`) and gives no link to another act's article.
