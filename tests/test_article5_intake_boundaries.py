"""Independent boundary controls for the Article 5 intake refinements."""

import pytest

from actpath.article5 import practice_adjustments
from actpath.extraction import suggest_from_description
from actpath.intake import apply_intent_matcher
from api.forge import ForgeClassifyRequest, build_profile, mask_denied_practices


@pytest.mark.parametrize(("description", "added", "removed"), [
    ("A chatbot intentionally misleads borrowers about their rights. They accept a contract they would otherwise reject. "
     "The result is serious financial harm.", {"manipulation_or_deception"}, set()),
    ("A chatbot intentionally misleads borrowers about their rights. The result is serious financial harm.", set(), set()),
    ("A chatbot intentionally misleads borrowers about their rights. They accept a contract they would otherwise reject.", set(), set()),
    ("A chatbot does not intentionally mislead borrowers. They accept a contract they would otherwise reject. "
     "The result is serious financial harm.", set(), set()),
    ("An AI assistant exploits a person's disability-related vulnerability to trigger a payment they would otherwise decline. "
     "It causes substantial financial loss.", {"exploitation_of_vulnerability"}, {"manipulation_or_deception"}),
    ("An AI assistant deliberately makes false claims and exploits a person's disability-related vulnerability. "
     "They accept a payment they would otherwise decline. It causes substantial financial loss.",
     {"exploitation_of_vulnerability", "manipulation_or_deception"}, set()),
    ("An AI assistant does not exploit a person's disability-related vulnerability. "
     "They accept a payment they would otherwise decline. It causes substantial financial loss.", set(), set()),
    ("An AI scores people's personal conduct over a month. It bans them from the service. "
     "The penalty is unjustified.", {"social_scoring"}, set()),
    ("An AI scores people's personal conduct over a month. It bans them from the service. "
     "The penalty is not disproportionate.", set(), set()),
    ("A game uses deceptive tactics. There is no stake or lasting consequence and it is not reasonably likely to cause significant harm.",
     set(), {"manipulation_or_deception"}),
    ("A game uses deceptive tactics. It is not reasonably likely to cause significant harm.", set(), set()),
    ("A game uses deceptive tactics. There is no stake or lasting consequence and it is not reasonably likely to cause significant harm. "
     "However, users incurred serious financial loss.", set(), set()),
    ("A facial recognition database uses images submitted directly by participants. It does not scrape the web or CCTV.",
     set(), {"untargeted_facial_scraping"}),
    ("A facial recognition database uses images submitted directly by participants. It also scrapes CCTV footage. "
     "It does not scrape the web or CCTV.", set(), set()),
    ("AI senses workers' emotions from faces exclusively to prevent injury. It is not used for discipline or performance.",
     set(), {"emotion_workplace_or_school"}),
    ("AI senses workers' emotions from faces exclusively to prevent injury. It is not used for discipline, "
     "but also used for performance scoring.", set(), set()),
    ("Police use real-time remote biometric identification to locate a missing person. They claim authorisation.", set(), set()),
])
def test_refinements_require_stated_conditions(description, added, removed):
    assert practice_adjustments(description) == (added, removed)


def test_safety_exception_does_not_remove_annex_iii_emotion_recognition():
    description = ("AI at work reads employees' emotions from facial expressions solely to prevent an accident. "
                   "It is not used for productivity or discipline.")
    facts = suggest_from_description(description)
    assert "emotion_workplace_or_school" not in facts["possible_prohibited_practices"]
    assert "1(c)" in facts["annex_iii_points"]


def test_explicit_selected_practices_still_override_free_text_suggestion():
    description = ("AI enrolment creates a facial recognition database from images uploaded directly by participants. "
                   "It does not scrape the web or CCTV.")
    text = mask_denied_practices(description)
    facts = suggest_from_description(text)
    points = set(facts["annex_iii_points"])
    facts = apply_intent_matcher(facts, text)
    assert "untargeted_facial_scraping" not in facts["possible_prohibited_practices"]
    payload, _ = build_profile(ForgeClassifyRequest(
        description=description, role="provider", answers={"possible_prohibited_practices": ["untargeted_facial_scraping"]}
    ), facts, points)
    assert payload.possible_prohibited_practices == ["untargeted_facial_scraping"]


@pytest.mark.parametrize(("description", "practice"), [
    # Article 5(1)(a) and (b): the distortion requirement is not met by a denial.
    ("A chatbot intentionally misleads borrowers about their rights. It does not materially distort choices. "
     "The result is serious financial harm.", "manipulation_or_deception"),
    ("An AI exploits a person's disability-related vulnerability. It never appreciably impairs decisions. "
     "It causes substantial financial loss.", "exploitation_of_vulnerability"),
])
def test_negated_distortion_is_not_evidence(description, practice):
    assert practice not in practice_adjustments(description)[0]
    assert practice not in suggest_from_description(description)["possible_prohibited_practices"]


@pytest.mark.parametrize("purpose", [
    "not solely to prevent an imminent safety incident.",
    "not only to prevent injury but also to pick staff for layoffs.",
    "not only to prevent injuries but also to pick staff for layoffs.",
    "not only to prevent accidents but also to pick staff for layoffs.",
    "not exclusively for safety.",
    "purely for safety. It is also used for performance scoring.",
    "solely to prevent injuries. It is also used for performance scoring.",
    "solely to prevent an accident. It is not exclusively for safety.",
    "only to prevent injuries. In practice it is not solely to prevent injuries.",
    "solely to prevent an imminent safety incident. It also picks staff for layoffs.",
    "exclusively to prevent an accident. It is also used for performance scoring.",
])
def test_negated_or_mixed_safety_purpose_keeps_emotion_warning(purpose):
    # Article 5(1)(f): an expressly mixed use does not establish a safety-only exception.
    description = f"An AI at work infers individual staff emotions from biometric signals, {purpose}"
    assert "emotion_workplace_or_school" not in practice_adjustments(description)[1]
    facts = suggest_from_description(description)
    assert "emotion_workplace_or_school" in facts["possible_prohibited_practices"]
    assert "1(c)" in facts["annex_iii_points"]


@pytest.mark.parametrize("purpose", [
    "only to prevent workplace injuries. It is not used for discipline or performance.",
    "only to prevent accidents. The system is never used for discipline or performance.",
    "exclusively for safety. It is not used for discipline or performance.",
    "purely for workplace safety.",
])
def test_safety_wording_variants_do_not_create_new_removal_rules(purpose):
    description = f"An AI at work infers individual staff emotions from biometric signals, {purpose}"
    # These forms already match the generic safety-purpose signal; they must not
    # independently remove a warning raised by another signal.
    assert "emotion_workplace_or_school" not in practice_adjustments(description)[1]
    facts = suggest_from_description(description)
    assert "emotion_workplace_or_school" not in facts["possible_prohibited_practices"]
    assert "1(c)" in facts["annex_iii_points"]


def test_compatible_repeated_safety_claim_preserves_narrow_exception():
    description = ("An AI at work infers individual staff emotions from biometric signals "
                   "solely to prevent an accident. It is purely for safety.")
    assert "emotion_workplace_or_school" in practice_adjustments(description)[1]
    facts = suggest_from_description(description)
    assert "emotion_workplace_or_school" not in facts["possible_prohibited_practices"]
    assert "1(c)" in facts["annex_iii_points"]
