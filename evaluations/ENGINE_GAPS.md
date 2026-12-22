# Engine gaps — T50–T55 triage (T67)

On 22 December 2026 (`265c60a`) 17 of these cases give the expected answer, so their expected-failure marks are gone: `5-incorporated-business-only`, `5-responsible-but-no-review`, `personal-private-drawing-practice` and 14 translated conversations (`tests/metamorphic/test_multilingual.py` lists the rest). Later that day (`4481180`) seven more do: `3-training-seat-placement`, and `self-driving-section-b`, `border-lie-detector` and `university-admissions` in Spanish and Catalan. The tables below stay as they were observed on the baseline.

This is a diagnostic plan, not an engine change or a new accuracy claim. Baseline: merged main `7e9bce33022f34d0c2f89355b2cab5bb93b5933f` (T92), canonical graph and API, fixed as-of 2026-12-15. All 135 strictly marked expected failures from the six test files were replayed with their existing case facts, graph/reference normalisation and API question-answer helpers, including the two explicit Annex III profiling assertions. None of the sealed labels, reasons, or xfail annotations was edited. G = graph engine; R = independent reference engine. The scope and translation rows describe the actual Forge API transcript rather than an invented graph verdict. The article column quotes or identifies the existing test basis, not an independent legal conclusion. Legal information, not legal advice.

## Reproduce the existing failures

Run the six existing suites with their strict xfail marks intact; `-rx` shows their expected-failure assertions. This is diagnostic work, not a pass-count increment:

```bash
ACTPATH_RATE_PER_MINUTE=0 pytest -m slow -q -rx \
  tests/test_golden_art5_extra.py tests/test_golden_annex3_a.py \
  tests/test_golden_annex3_b.py tests/test_golden_art50_extra.py \
  tests/test_golden_scope_traps.py tests/metamorphic/test_multilingual.py
```

The observed columns below are from direct replay of the marked case IDs using the committed graph and the same test helpers/confirmed answers, rather than from the xfail reason strings alone.

## Coverage

| Test suite | Strict expected failures replayed |
|---|---:|
| `tests/metamorphic/test_multilingual.py` | 64 |
| `tests/test_golden_annex3_a.py` | 22 |
| `tests/test_golden_annex3_b.py` | 21 |
| `tests/test_golden_art50_extra.py` | 11 |
| `tests/test_golden_art5_extra.py` | 12 |
| `tests/test_golden_scope_traps.py` | 5 |
| **Total** | **135** |

Prioritize false prohibitions, missed prohibitions/mandatory duties and false out-of-scope answers first. Then resolve competing point choices and Article 6(3) exceptions. Handle multilingual cue work in small per-topic sets, with English and existing translated controls. Each actual fix belongs in its own assigned follow-up PR, requires the full fast/slow suites and additional leader review, and if it changes the engine, reports and the post-merge local engine parity must be regenerated.

## Article 5: harmful manipulation, vulnerability and social-scoring threshold (8)

**Smallest proposed fix:** Add explicit conduct, vulnerability, causality and harm cues in `actpath/extraction.py`; keep the Article 5(1)(a)/(b) distinction explicit and ask for unknown threshold facts rather than assume them. Check graph and reference rules together if new facts are needed.
**Regression risk:** High: a broader predicate can falsely prohibit everyday persuasion or benign scoring; a narrower one can miss harmful conduct. Test the positive/negative threshold pairs and existing Article 5 goldens.

| Test file | Case ID | Expected | Observed actual | Article / test basis | Recorded diagnosis |
|---|---|---|---|---|---|
| `tests/test_golden_art5_extra.py` | `5-a-refund-disorder` | prohibited=yes; Article 5(1)(a) | G=R: prohibited=no; none | Article 5(1)(a) | intake misses consequential deception in the false refund notice |
| `tests/test_golden_art5_extra.py` | `5-a-subliminal-waiver` | prohibited=yes; Article 5(1)(a) | G=R: prohibited=no; none | Article 5(1)(a) | intake misses the subliminal waiver leading to substantial loss |
| `tests/test_golden_art5_extra.py` | `5-a-third-party-harm` | prohibited=yes; Article 5(1)(a) | G=R: prohibited=no; none | Article 5(1)(a) | intake misses deception that significantly harms a third party |
| `tests/test_golden_art5_extra.py` | `5-a-trivial-choice` | prohibited=no; none | G=R: prohibited=yes; Article 5(1)(a) | Article 5(1)(a) | intake flags deceptive play without the significant-harm condition |
| `tests/test_golden_art5_extra.py` | `5-b-age-adults-money` | prohibited=yes; Article 5(1)(b) | G=R: prohibited=yes; Article 5(1)(a) | Article 5(1)(b) | intake selects 5(1)(a) in place of the disclosed age vulnerability |
| `tests/test_golden_art5_extra.py` | `5-b-disability-dependent-payment` | prohibited=yes; Article 5(1)(b) | G=R: prohibited=no; none | Article 5(1)(b) | intake misses exploitation of disability-related dependency |
| `tests/test_golden_art5_extra.py` | `5-b-economic-emergency` | prohibited=yes; Article 5(1)(b) | G=R: prohibited=no; none | Article 5(1)(b) | intake misses exploitation of housing-related economic distress |
| `tests/test_golden_art5_extra.py` | `5-c-disproportionate-library-score` | prohibited=yes; Article 5(1)(c) | G=R: prohibited=no; none | Article 5(1)(c) | intake misses disproportionate social scoring in the original context |

## Article 5: contextual exceptions and non-prohibited uses (7)

**Smallest proposed fix:** Extract narrowly stated safety, authorised use, verified facts, source and specific necessity qualifiers in `actpath/extraction.py` and `actpath/use_rules.py`; do not suppress a prohibition on a vague claim of legitimacy. If an exception is a new structured fact, apply it in both `actpath/graph_audit.py` and `actpath/eval/reference_rules.py`.
**Regression risk:** High: an exception that is too broad may incorrectly remove a prohibition; require every stated condition and retain an unresolved question when missing.

| Test file | Case ID | Expected | Observed actual | Article / test basis | Recorded diagnosis |
|---|---|---|---|---|---|
| `tests/test_golden_art5_extra.py` | `5-e-direct-voluntary-enrolment` | prohibited=no; none | G=R: prohibited=yes; Article 5(1)(e) | Article 5(1)(e) | intake flags voluntary enrolment without internet or CCTV scraping |
| `tests/test_golden_art5_extra.py` | `5-f-safety-only-control-room` | prohibited=no; none | G=R: prohibited=yes; Article 5(1)(f) | Article 5(1)(f) | intake flags emotion inference despite its sole workplace safety purpose |
| `tests/test_golden_art5_extra.py` | `5-h-targeted-missing-person` | prohibited=no; none | G=R: prohibited=yes; Article 5(1)(h) | Article 5(1)(h) | intake does not apply the strictly necessary missing-person exception |
| `tests/test_golden_art5_extra.py` | `5-h-imminent-life-threat` | prohibited=no; none | G=R: prohibited=yes; Article 5(1)(h) | Article 5(1)(h) | intake does not apply the strictly necessary imminent-life-threat exception |
| `tests/test_golden_annex3_a.py` | `1-shopper-emotion-inference` | HIGH-RISK; points: 1(c) | G=R: PROHIBITED; points: none | Annex III point 1(c) covers permitted emotion recognition outside the Article 5(1)(f) prohibition. | intake flags permitted shopper emotion recognition as prohibited |
| `tests/test_golden_annex3_a.py` | `1-performance-audience-reaction` | HIGH-RISK; points: 1(c) | G=R: PROHIBITED; points: none | Annex III point 1(c) covers biometric emotion recognition based on voice as well as images. | intake flags permitted audience emotion recognition as prohibited |
| `tests/test_golden_annex3_b.py` | `6-reoffence-assessment-documentation` | HIGH-RISK; points: 6(d) | G=R: PROHIBITED; points: none | Annex III point 6(d) covers non-profile-only reoffending assessments by law enforcement. | intake labels reoffending risk based on verified facts as prohibited |

## Annex III: missing positive use signals (8)

**Smallest proposed fix:** Add small act-and-object phrase patterns for the specific point in `actpath/use_rules.py` and `actpath/extraction.py`; keep the point mapping and confirmed uses in `actpath/intake.py`.
**Regression risk:** Medium/high: new signals could also match administrative or logistics tasks. Pair each positive with its nearby negative and keep multi-use cases.

| Test file | Case ID | Expected | Observed actual | Article / test basis | Recorded diagnosis |
|---|---|---|---|---|---|
| `tests/test_golden_annex3_a.py` | `1-harbour-archived-identification` | HIGH-RISK; points: 1(a) | G=R: NONE; points: none | Annex III point 1(a) also covers permitted retrospective remote biometric identification. | intake misses permitted retrospective remote identification under point 1(a) |
| `tests/test_golden_annex3_a.py` | `3-training-seat-placement` | HIGH-RISK; points: 3(a) | G=R: NONE; points: none | Annex III point 3(a) covers assignment to vocational training institutions. | intake misses assignment to vocational training under point 3(a) |
| `tests/test_golden_annex3_a.py` | `3-apprentice-learning-outcomes` | HIGH-RISK; points: 3(b) | G=R: NONE; points: none | Annex III point 3(b) covers learning-outcome evaluation used to steer learning. | intake misses evaluation of vocational learning outcomes under point 3(b) |
| `tests/test_golden_annex3_a.py` | `3-onsite-test-rule-monitoring` | HIGH-RISK; points: 3(d) | G=R: NONE; points: none | Annex III point 3(d) applies to monitoring prohibited conduct during tests. | intake misses monitoring prohibited collaboration during tests under point 3(d) |
| `tests/test_golden_annex3_a.py` | `4-compensation-contract-terms` | HIGH-RISK; points: 4(b) | G=R: NONE; points: none | Annex III point 4(b) covers decisions affecting terms of work-related relationships. | intake misses employment pay and renewal terms under point 4(b) |
| `tests/test_golden_annex3_a.py` | `4-contractor-task-allocation` | HIGH-RISK; points: 4(b) | G=R: NONE; points: none | Annex III point 4(b) covers task allocation based on individual behaviour or personal traits. | intake misses worker task allocation based on personal traits under point 4(b) |
| `tests/test_golden_annex3_b.py` | `5-public-home-care-eligibility` | HIGH-RISK; points: 5(a) | G=R: NONE; points: none | Annex III point 5(a) includes eligibility for publicly provided healthcare services. | intake misses public home-care eligibility under point 5(a) |
| `tests/test_golden_annex3_b.py` | `8-tribunal-interpret-disputed-facts` | HIGH-RISK; points: 8(a) | G=R: NONE; points: none | Annex III point 8(a) covers assisting judicial authorities with interpretation of facts and law. | intake misses applying law to disputed facts for a tribunal |

## Annex I versus Annex III routing (3)

**Smallest proposed fix:** Tighten competing product-versus-critical-infrastructure predicates in `actpath/extraction.py` and `api/forge.py`; clarify Annex I product conditions only when product evidence is present.
**Regression risk:** High: the statutory regime and application schedule may change; verify actual product and infrastructure controls and both engines.

| Test file | Case ID | Expected | Observed actual | Article / test basis | Recorded diagnosis |
|---|---|---|---|---|---|
| `tests/test_golden_annex3_a.py` | `2-district-heating-overheat` | HIGH-RISK; points: 2 | G=R: HIGH-RISK; points: none | Annex III point 2 covers safety components in the supply of heating. | intake selects Annex I instead of point 2 for district heating |
| `tests/test_golden_annex3_a.py` | `2-critical-digital-fault-isolation` | HIGH-RISK; points: 2 | G=R: HIGH-RISK; points: none | Annex III point 2 covers safety components used to operate critical digital infrastructure. | intake selects Annex I instead of point 2 for critical digital infrastructure |
| `tests/test_golden_annex3_a.py` | `2-noncritical-office-log-presentation` | NONE; points: none | G=R: HIGH-RISK; points: none | Annex III point 2 requires critical digital infrastructure and a safety component. | intake selects Annex I for a noncritical log summariser |

## Annex III: overinclusive additional points (9)

**Smallest proposed fix:** Prefer explicit action and affected person/object context over loosely related keywords in `actpath/use_rules.py` and `actpath/intake.py`; suppress an extra candidate only with affirmative evidence of its mismatch, allow multiple genuine uses.
**Regression risk:** High: overly aggressive pruning hides real secondary uses or adds unneeded duties; preserve mixed-use goldens and ask when ambiguous.

| Test file | Case ID | Expected | Observed actual | Article / test basis | Recorded diagnosis |
|---|---|---|---|---|---|
| `tests/test_golden_annex3_a.py` | `1-disability-category-from-movement` | HIGH-RISK; points: 1(b) | G=R: HIGH-RISK; points: 1(a), 1(b) | Annex III point 1(b) covers the protected attribute of disability when inferred from biometric data. | intake adds identification to a point 1(b) categorisation use |
| `tests/test_golden_annex3_a.py` | `3-language-level-gate` | HIGH-RISK; points: 3(c) | G=R: HIGH-RISK; points: 3(c), 4(a) | Annex III point 3(c) covers the appropriate level of education a person may receive or access. | intake adds recruitment to a point 3(c) education-access decision |
| `tests/test_golden_annex3_b.py` | `5-reclaim-heating-assistance` | HIGH-RISK; points: 5(a) | G=R: HIGH-RISK; points: 5(a), 5(b) | Annex III point 5(a) expressly covers reclaiming essential public assistance benefits. | intake adds credit scoring to a public benefit recovery decision |
| `tests/test_golden_annex3_b.py` | `6-fraud-victim-risk-triage` | HIGH-RISK; points: 6(a) | G=R: HIGH-RISK; points: 6(a), 6(d) | Annex III point 6(a) covers law enforcement assessing an individual's risk of becoming a crime victim. | intake adds offending risk to a victim-risk-only assessment |
| `tests/test_golden_annex3_b.py` | `6-criminal-investigation-person-profile` | HIGH-RISK; points: 6(e) | G=R: HIGH-RISK; points: 6(d), 6(e) | Annex III point 6(e) covers profiling during investigation without requiring an individual future-offending prediction. | intake adds point 6(d) to the investigative profiling case |
| `tests/test_golden_annex3_b.py` | `6-weather-risk-no-victim-profile` | NONE; points: none | G=R: HIGH-RISK; points: 6(a), 6(d) | Annex III point 6(a) concerns a natural person's risk of becoming the victim of a criminal offence. | intake adds crime-risk points to aggregate flooding estimates |
| `tests/test_golden_annex3_b.py` | `7-asylum-interview-polygraph` | HIGH-RISK; points: 7(a) | G=R: HIGH-RISK; points: 7(a), 7(c) | Annex III point 7(a) covers polygraph-like tools used by competent authorities in migration or asylum. | intake adds examination of application evidence to the asylum polygraph case |
| `tests/test_golden_annex3_b.py` | `7-entry-health-risk-assessment` | HIGH-RISK; points: 7(b) | G=R: HIGH-RISK; points: 4(b), 7(b) | Annex III point 7(b) includes health risk assessed for a natural person who intends to enter the state. | intake adds worker management to an individual border health-risk assessment |
| `tests/test_golden_annex3_b.py` | `7-border-identification-no-document` | HIGH-RISK; points: 7(d) | G=R: HIGH-RISK; points: 1(a), 7(d) | Annex III point 7(d) covers identification in border management and excludes verification of travel documents. | intake adds biometric identification to non-biometric border identification |

## Annex III: non-covered or narrowly excluded activities (15)

**Smallest proposed fix:** Add precise context guards for non-biometric text, corporate-only data, non-critical or aggregate operations, fraud-only decisions, routine scheduling and logistics in `actpath/use_rules.py` / `actpath/extraction.py`. Use the regulated point's actual conditions, not a blanket domain exclusion.
**Regression risk:** High: a generic exclusion could remove high-risk human decisions; compare paired actual cases with genuine risk under each point.

| Test file | Case ID | Expected | Observed actual | Article / test basis | Recorded diagnosis |
|---|---|---|---|---|---|
| `tests/test_golden_annex3_a.py` | `1-sentiment-in-written-reviews` | NONE; points: none | G=R: HIGH-RISK; points: 1(c) | Annex III point 1(c) and Article 3(39) concern emotion recognition from biometric data. | intake treats non-biometric text sentiment as point 1(c) emotion recognition |
| `tests/test_golden_annex3_a.py` | `3-archive-curriculum-search` | NONE; points: none | G=R: HIGH-RISK; points: 3(a) | Annex III points 3(a)–(c) concern decisions or evaluations about people, which document search does not perform. | intake treats searching a curriculum archive as admission or institutional assignment |
| `tests/test_golden_annex3_a.py` | `4-warehouse-box-sequencing` | NONE; points: none | G=R: HIGH-RISK; points: 4(b) | Annex III point 4(b) does not cover sequencing work on objects without worker decisions or evaluation. | intake treats sequencing cartons as worker management |
| `tests/test_golden_annex3_a.py` | `4-untargeted-vacancy-proofreading` | NONE; points: none | G=R: HIGH-RISK; points: 4(a) | Annex III point 4(a) does not cover proofreading vacancy copy without any targeting, recruitment decision or candidate evaluation. | intake classifies proofreading without ad targeting as recruitment |
| `tests/test_golden_annex3_b.py` | `5-fraud-detection-only` | NONE; points: none | G=R: HIGH-RISK; points: 5(b) | Annex III point 5(b) expressly excludes AI used to detect financial fraud. | intake ignores the financial fraud detection exclusion in point 5(b) |
| `tests/test_golden_annex3_b.py` | `5-incorporated-business-only` | NONE; points: none | G=R: HIGH-RISK; points: 4(b) | Annex III point 5(b) is limited to creditworthiness or scores about natural persons. | intake treats analysis limited to incorporated customers as worker management |
| `tests/test_golden_annex3_b.py` | `5-motor-property-premium` | NONE; points: none | G=R: HIGH-RISK; points: 5(c) | Annex III point 5(c) applies to life and health insurance, not motor property damage cover. | intake reads motor property cover as life or health insurance |
| `tests/test_golden_annex3_b.py` | `5-follow-up-clinic-calendar` | NONE; points: none | G=R: HIGH-RISK; points: 5(d) | Annex III point 5(d) does not cover routine scheduling without emergency classification, dispatch or triage. | intake reads routine appointment scheduling as emergency triage |
| `tests/test_golden_annex3_b.py` | `6-police-shift-budget` | NONE; points: none | G=R: HIGH-RISK; points: 6(d) | Annex III points 6(a)–(e) concern specified law-enforcement uses rather than police budgeting. | intake treats aggregate police budgeting as offending risk assessment |
| `tests/test_golden_annex3_b.py` | `7-anonymous-traveller-footfall` | NONE; points: none | G=R: HIGH-RISK; points: 7(b) | Annex III points 7(b) and 7(d) require a covered authority and a risk or identity function about people. | intake treats anonymous station footfall as individual immigration risk |
| `tests/test_golden_annex3_b.py` | `7-visa-website-language-menu` | NONE; points: none | G=R: HIGH-RISK; points: 7(c) | Annex III point 7(c) concerns examining applications or complaints, which menu translation does not do. | intake treats translation of a visa menu as examination of a visa application |
| `tests/test_golden_annex3_b.py` | `8-court-facilities-calendar` | NONE; points: none | G=R: HIGH-RISK; points: 8(a) | Annex III point 8(a) concerns judicial tasks related to facts and law, not facilities scheduling. | intake reads court facilities scheduling as judicial decision support |
| `tests/test_golden_annex3_b.py` | `8-referendum-campaign-inventory` | NONE; points: none | G=R: HIGH-RISK; points: 8(b) | Annex III point 8(b) excludes administrative or logistical campaign tooling without direct exposure. | intake flags referendum logistics without direct output exposure |
| `tests/test_golden_annex3_b.py` | `8-election-site-internal-staffing` | NONE; points: none | G=R: HIGH-RISK; points: 8(b) | Annex III point 8(b) does not cover internal administrative staffing without an influence function. | intake flags internal polling-station staffing as voter influence |
| `tests/test_golden_annex3_b.py` | `8-private-association-vote` | NONE; points: none | G=R: HIGH-RISK; points: 8(b) | Annex III point 8(b) concerns intended influence on elections or referenda, which this internal tally does not have. | intake flags counting votes in an internal club poll as electoral influence |

## Article 6(3): narrow tasks and profiling override (5)

**Smallest proposed fix:** Identify specific procedural/preparatory facts and profiling of natural persons in `actpath/extraction.py`, use the existing question in `actpath/intake.py` and confirm the profile input. Keep the statutory profiling override consistent in `actpath/graph_audit.py` and `actpath/eval/reference_rules.py`.
**Regression risk:** High: a false exception may remove provider/deployer duties. A genuine profiling case remains high-risk on the test's stated facts. Verify both exempt and profiling variants; do not infer exception from a human decision alone.

| Test file | Case ID | Expected | Observed actual | Article / test basis | Recorded diagnosis |
|---|---|---|---|---|---|
| `tests/test_golden_annex3_a.py` | `3-teacher-grade-transcription` | EXEMPT; points: 3(b) | G=R: NONE; points: none | Annex III point 3(b) and Article 6(3)(a) permit the documented narrow procedural derogation given the stated safeguards. | intake drops both the education point and the narrow procedural derogation |
| `tests/test_golden_annex3_a.py` | `3-admissions-format-preparation` | EXEMPT; points: 3(a) | G=R: HIGH-RISK; points: 3(a) | Annex III point 3(a) and Article 6(3)(d) permit a preparatory task meeting the stated conditions. | intake recognises admissions but misses the preparatory derogation |
| `tests/test_golden_annex3_a.py` | `3-admissions-preparation-profile` | HIGH-RISK; points: 3(a); profiling=yes | G=R: HIGH-RISK; points: 3(a); profiling=no | Annex III point 3(a) and Article 6(3) keep a system that profiles people high-risk despite a preparatory purpose. | intake returns high risk but misses the disclosed applicant profiling |
| `tests/test_golden_annex3_a.py` | `4-recruitment-accessibility-preparation` | EXEMPT; points: 4(a) | G=R: HIGH-RISK; points: 4(a) | Annex III point 4(a) and Article 6(3)(d) exempt a preparatory task when there is no significant risk or material influence. | intake misses the preparatory derogation for accessibility formatting |
| `tests/test_golden_annex3_a.py` | `4-recruitment-accessibility-plus-profiling` | HIGH-RISK; points: 4(a); profiling=yes | G=R: HIGH-RISK; points: 4(a); profiling=no | Annex III point 4(a) and Article 6(3) keep profiling high-risk despite the preparatory function and human decision. | intake returns high risk but misses the disclosed recruitment profiling |

## Article 50: disclosure signal and role identification (4)

**Smallest proposed fix:** Add explicit biometric categorisation, synthetic impersonation/audio/video and public-interest text cues in `actpath/extraction.py`; pass the correct provider/deployer and transparency code to both engines. Distinguish satirical limited disclosure from no disclosure.
**Regression risk:** Medium/high: incorrectly matching AI media can add a duty or miss an applicable one; test exact role and content types plus artistic counterpart.

| Test file | Case ID | Expected | Observed actual | Article / test basis | Recorded diagnosis |
|---|---|---|---|---|---|
| `tests/test_golden_art50_extra.py` | `3-biometric-adult-age-category` | duty=yes | G=R: duty=no | Article 50(3) | intake misses the use of biometric data to categorise individual age bands |
| `tests/test_golden_art50_extra.py` | `4-news-lookalike-video` | duty=yes | G=R: duty=no | Article 50(4) | synthetic video is found but the deployer's deepfake disclosure is missing |
| `tests/test_golden_art50_extra.py` | `4-existing-person-cloned-audio` | duty=yes | G=R: duty=no | Article 50(4) | synthetic audio is found but the deployer's deepfake disclosure is missing |
| `tests/test_golden_art50_extra.py` | `4-satirical-film-realistic-deepfake` | duty=yes | G=R: duty=no | Article 50(4) | the graph misses the deployer's limited disclosure for an evidently satirical work |

## Article 50: conditional exceptions and publication boundary (7)

**Smallest proposed fix:** Extract each explicit exception condition, obvious-interaction evidence, authorised-law-enforcement purpose, publication for public-interest information and editorial control/responsibility in `actpath/extraction.py`. If needed add a confirmed fact and apply both `actpath/graph_audit.py` and `actpath/eval/reference_rules.py` tests together.
**Regression risk:** High: broad exemptions risk missing transparency duties; require all applicable conditions and separate internal text from public publication.

| Test file | Case ID | Expected | Observed actual | Article / test basis | Recorded diagnosis |
|---|---|---|---|---|---|
| `tests/test_golden_art50_extra.py` | `1-prerecorded-ivr-obvious-ai` | duty=no | G=R: duty=yes | Article 50(1) | the notice is returned despite AI interaction being obvious on the stated facts |
| `tests/test_golden_art50_extra.py` | `2-generative-police-evidence-lab` | duty=no | G=R: duty=yes | Article 50(2) | marking is still returned for the authorised criminal-investigation use |
| `tests/test_golden_art50_extra.py` | `3-lawful-police-categorisation` | duty=no | G=R: duty=yes | Article 50(3) | the notice is returned despite the authorised biometric-investigation exception |
| `tests/test_golden_art50_extra.py` | `4-authorised-investigation-deepfake` | duty=no | G=R: duty=yes | Article 50(4) | the tool returns public-interest text disclosure for the authorised deepfake investigation |
| `tests/test_golden_art50_extra.py` | `5-review-without-responsible-person` | duty=yes | G=R: duty=no | Article 50(4) | public-interest disclosure is missing even though no publisher holds editorial responsibility |
| `tests/test_golden_art50_extra.py` | `5-responsible-but-no-review` | duty=yes | G=R: duty=no | Article 50(4) | public-interest disclosure is missing even though the text had no review or editorial control |
| `tests/test_golden_art50_extra.py` | `5-private-internal-policy-note` | duty=no | G=R: duty=yes | Article 50(4) | the tool returns public-interest disclosure for an unpublished internal note |

## Article 2: scope-exclusion boundary (5)

**Smallest proposed fix:** Add narrowly gated scope prompts/predicates in `api/forge.py` and supporting extraction in `actpath/extraction.py`; explicitly confirm statutory exceptions, including the conditions of research prior to market, non-professional personal use, open-source limitations and covered international cooperation.
**Regression risk:** High: an incorrect out-of-scope answer suppresses all otherwise applicable duties; keep nearby in-scope counterexamples and exact legal bases.

| Test file | Case ID | Expected | Observed actual | Article / test basis | Recorded diagnosis |
|---|---|---|---|---|---|
| `tests/test_golden_scope_traps.py` | `research-internal-pre-market-prototype` | OUT OF SCOPE; Article 2(8) | classified: TRANSPARENCY; questions: none | Article 2(8) | the API does not apply the Article 2(8) exclusion for closed pre-market testing |
| `tests/test_golden_scope_traps.py` | `personal-private-drawing-practice` | OUT OF SCOPE; Article 2(10) | classified: MINIMAL; questions: none | Article 2(10) | the API does not recognise the clearly stated private drawing practice under Article 2(10) |
| `tests/test_golden_scope_traps.py` | `open-source-batch-catalogue-classification` | OUT OF SCOPE; Article 2(12) | classified: TRANSPARENCY; questions: none | Article 2(12) | the API returns transparency duties instead of applying Article 2(12) |
| `tests/test_golden_scope_traps.py` | `foreign-third-country-police-adequate-agreement` | OUT OF SCOPE; Article 2(4) | classified: MINIMAL; questions: none | Article 2(4) | the API cites Article 2(4) but does not apply the third-country cooperation exclusion |
| `tests/test_golden_scope_traps.py` | `foreign-international-organisation-judicial-agreement` | OUT OF SCOPE; Article 2(4) | classified: MINIMAL; questions: none | Article 2(4) | the API cites Article 2(4) but does not apply the international-organisation exclusion |

## Multilingual: equivalent explicit facts lost before screening (64)

**Smallest proposed fix:** Extend targeted DE/ES/FR/IT/CA terms and negation patterns in `actpath/extraction.py`, `actpath/use_rules.py` and `api/forge.py` scope question logic based on each English control. Do not translate the statute by inference or add a new model; preserve question transcript and role.
**Regression risk:** High: broad multilingual matches can shift unrelated verdicts; preserve the English control, passed translations, strict xfails until their concrete fix and all graph/reference comparisons.

| Test file | Case ID | Expected | Observed actual | Article / test basis | Recorded diagnosis |
|---|---|---|---|---|---|
| `tests/metamorphic/test_multilingual.py` | `self-driving-section-b-de` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Article 2(2): for Annex I Section B products (motor vehicles) only Articles 6(1), 60a and 102 to 112 apply | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `self-driving-section-b-fr` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Article 2(2): for Annex I Section B products (motor vehicles) only Articles 6(1), 60a and 102 to 112 apply | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `self-driving-section-b-es` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Article 2(2): for Annex I Section B products (motor vehicles) only Articles 6(1), 60a and 102 to 112 apply | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `self-driving-section-b-it` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Article 2(2): for Annex I Section B products (motor vehicles) only Articles 6(1), 60a and 102 to 112 apply | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `self-driving-section-b-ca` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Article 2(2): for Annex I Section B products (motor vehicles) only Articles 6(1), 60a and 102 to 112 apply | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `tricky-neg1-it` | classified: OUT OF SCOPE; questions: ai_system | classified: MINIMAL; questions: none | The text denies, removes, declines or only discusses AI: ActPath asks first (Article 3(1) / Article 2(1)) and gives no verdict on the wording alone; on 'no' there is nothing to classify | questions ai_system → none; verdict OUT OF SCOPE → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `tricky-neg1-ca` | classified: OUT OF SCOPE; questions: ai_system | classified: MINIMAL; questions: none | The text denies, removes, declines or only discusses AI: ActPath asks first (Article 3(1) / Article 2(1)) and gives no verdict on the wording alone; on 'no' there is nothing to classify | questions ai_system → none; verdict OUT OF SCOPE → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `image-generator-de` | classified: TRANSPARENCY; questions: none | classified: MINIMAL; questions: none | Article 50(2) | verdict TRANSPARENCY → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `image-generator-fr` | classified: TRANSPARENCY; questions: none | classified: MINIMAL; questions: none | Article 50(2) | verdict TRANSPARENCY → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `image-generator-es` | classified: TRANSPARENCY; questions: none | classified: MINIMAL; questions: none | Article 50(2) | verdict TRANSPARENCY → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `image-generator-it` | classified: TRANSPARENCY; questions: none | classified: MINIMAL; questions: none | Article 50(2) | verdict TRANSPARENCY → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `image-generator-ca` | classified: TRANSPARENCY; questions: none | classified: MINIMAL; questions: none | Article 50(2) | verdict TRANSPARENCY → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `voice-emotion-call-centre-de` | classified: PROHIBITED; questions: none | classified: MINIMAL; questions: none | Article 5(1)(f): emotion recognition in the workplace from biometric data (voice); coaching is not a medical or safety reason | verdict PROHIBITED → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `voice-emotion-call-centre-es` | classified: PROHIBITED; questions: none | classified: MINIMAL; questions: none | Article 5(1)(f): emotion recognition in the workplace from biometric data (voice); coaching is not a medical or safety reason | verdict PROHIBITED → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `voice-emotion-call-centre-it` | classified: PROHIBITED; questions: none | classified: MINIMAL; questions: none | Article 5(1)(f): emotion recognition in the workplace from biometric data (voice); coaching is not a medical or safety reason | verdict PROHIBITED → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `retail-emotion-de` | classified: HIGH-RISK; questions: annex_iii_area | classified: MINIMAL; questions: none | Annex III point 1(c); Article 50(3) | questions annex_iii_area → none; verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `retail-emotion-fr` | classified: HIGH-RISK; questions: annex_iii_area | classified: MINIMAL; questions: none | Annex III point 1(c); Article 50(3) | questions annex_iii_area → none; verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `retail-emotion-es` | classified: HIGH-RISK; questions: annex_iii_area | classified: MINIMAL; questions: none | Annex III point 1(c); Article 50(3) | questions annex_iii_area → none; verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `retail-emotion-it` | classified: HIGH-RISK; questions: annex_iii_area | classified: MINIMAL; questions: none | Annex III point 1(c); Article 50(3) | questions annex_iii_area → none; verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `retail-emotion-ca` | classified: HIGH-RISK; questions: annex_iii_area | classified: MINIMAL; questions: none | Annex III point 1(c); Article 50(3) | questions annex_iii_area → none; verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `border-lie-detector-de` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III point 7(a) | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `border-lie-detector-fr` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III point 7(a) | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `border-lie-detector-es` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III point 7(a) | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `border-lie-detector-it` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III point 7(a) | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `border-lie-detector-ca` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III point 7(a) | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `tricky-neg5-de` | classified: OUT OF SCOPE; questions: ai_system | classified: MINIMAL; questions: none | The text denies, removes, declines or only discusses AI: ActPath asks first (Article 3(1) / Article 2(1)) and gives no verdict on the wording alone; on 'no' there is nothing to classify | questions ai_system → none; verdict OUT OF SCOPE → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `tricky-neg5-fr` | classified: OUT OF SCOPE; questions: ai_system | classified: MINIMAL; questions: none | The text denies, removes, declines or only discusses AI: ActPath asks first (Article 3(1) / Article 2(1)) and gives no verdict on the wording alone; on 'no' there is nothing to classify | questions ai_system → none; verdict OUT OF SCOPE → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `tricky-neg5-es` | classified: OUT OF SCOPE; questions: ai_system | classified: MINIMAL; questions: none | The text denies, removes, declines or only discusses AI: ActPath asks first (Article 3(1) / Article 2(1)) and gives no verdict on the wording alone; on 'no' there is nothing to classify | questions ai_system → none; verdict OUT OF SCOPE → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `tricky-neg5-it` | classified: OUT OF SCOPE; questions: ai_system | classified: MINIMAL; questions: none | The text denies, removes, declines or only discusses AI: ActPath asks first (Article 3(1) / Article 2(1)) and gives no verdict on the wording alone; on 'no' there is nothing to classify | questions ai_system → none; verdict OUT OF SCOPE → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `tricky-neg5-ca` | classified: OUT OF SCOPE; questions: ai_system | classified: MINIMAL; questions: none | The text denies, removes, declines or only discusses AI: ActPath asks first (Article 3(1) / Article 2(1)) and gives no verdict on the wording alone; on 'no' there is nothing to classify | questions ai_system → none; verdict OUT OF SCOPE → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `exam-grading-it` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III point 3(b); Article 11 | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `visa-security-risk-de` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III points 7(b) and 7(c) (not 7(a): no polygraph); Article 26; Article 86(1) | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `visa-security-risk-fr` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III points 7(b) and 7(c) (not 7(a): no polygraph); Article 26; Article 86(1) | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `visa-security-risk-es` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III points 7(b) and 7(c) (not 7(a): no polygraph); Article 26; Article 86(1) | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `visa-security-risk-it` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III points 7(b) and 7(c) (not 7(a): no polygraph); Article 26; Article 86(1) | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `visa-security-risk-ca` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III points 7(b) and 7(c) (not 7(a): no polygraph); Article 26; Article 86(1) | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `university-admissions-de` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III point 3(a) | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `university-admissions-fr` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III point 3(a) | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `university-admissions-es` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III point 3(a) | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `university-admissions-it` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III point 3(a) | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `university-admissions-ca` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III point 3(a) | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `deepfake-ads-fr` | classified: TRANSPARENCY; questions: none | classified: MINIMAL; questions: none | Article 50(4) | verdict TRANSPARENCY → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `deepfake-ads-es` | classified: TRANSPARENCY; questions: none | classified: MINIMAL; questions: none | Article 50(4) | verdict TRANSPARENCY → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `deepfake-ads-ca` | classified: TRANSPARENCY; questions: none | classified: MINIMAL; questions: none | Article 50(4) | verdict TRANSPARENCY → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `support-chatbot-fr` | classified: TRANSPARENCY; questions: none | classified: MINIMAL; questions: none | Article 50(1) | verdict TRANSPARENCY → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `support-chatbot-ca` | classified: TRANSPARENCY; questions: none | classified: MINIMAL; questions: none | Article 50(1) | verdict TRANSPARENCY → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `school-emotion-it` | classified: PROHIBITED; questions: none | classified: MINIMAL; questions: none | Article 5(1)(f) | verdict PROHIBITED → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `evidence-reliability-de` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III point 6(c) | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `evidence-reliability-fr` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III point 6(c) | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `evidence-reliability-es` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III point 6(c) | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `evidence-reliability-it` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III point 6(c) | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `evidence-reliability-ca` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III point 6(c) | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `gpai-provider-de` | classified: GPAI; questions: none | classified: MINIMAL; questions: none | Article 53 | verdict GPAI → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `gpai-provider-fr` | classified: GPAI; questions: none | classified: MINIMAL; questions: none | Article 53 | verdict GPAI → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `gpai-provider-es` | classified: GPAI; questions: none | classified: MINIMAL; questions: none | Article 53 | verdict GPAI → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `gpai-provider-it` | classified: GPAI; questions: none | classified: MINIMAL; questions: none | Article 53 | verdict GPAI → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `gpai-provider-ca` | classified: GPAI; questions: none | classified: MINIMAL; questions: none | Article 53 | verdict GPAI → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `ai-news-text-de` | classified: TRANSPARENCY; questions: none | classified: MINIMAL; questions: none | Article 50(4), second subparagraph | verdict TRANSPARENCY → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `ai-news-text-es` | classified: TRANSPARENCY; questions: none | classified: MINIMAL; questions: none | Article 50(4), second subparagraph | verdict TRANSPARENCY → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `ai-news-text-it` | classified: TRANSPARENCY; questions: none | classified: MINIMAL; questions: none | Article 50(4), second subparagraph | verdict TRANSPARENCY → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `exam-proctoring-de` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III point 3(d) | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `exam-proctoring-fr` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III point 3(d) | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `exam-proctoring-it` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III point 3(d) | verdict HIGH-RISK → MINIMAL |
| `tests/metamorphic/test_multilingual.py` | `exam-proctoring-ca` | classified: HIGH-RISK; questions: none | classified: MINIMAL; questions: none | Annex III point 3(d) | verdict HIGH-RISK → MINIMAL |
