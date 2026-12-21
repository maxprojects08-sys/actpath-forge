"""Which words say that a system evaluates people (Article 6(3), last subparagraph), and which only deny it."""

import pytest

from actpath.profiling import profiling_phrase

DENIED = [
    "We buy a tool that converts CVs into one common format. It does not score, rank or filter applicants. A recruiter reads every CV and decides.",
    "It doesn\u2019t rank candidates.",
    "The tool never scores, ranks or filters applicants.",
    "It reformats CVs without scoring or ranking the applicants.",
    "No scoring, ranking or evaluation of candidates takes place.",
    "It does not look at CVs or rate anyone.",
    "It is not used to score applicants.",
    "Applicants are not ranked. A recruiter reads every CV.",
    "It does not score and rank applicants.",
    "The system does not read, summarise, translate, interpret or evaluate applicants.",
    "It neither scores nor ranks applicants.",
    "It does not assess, evaluate, rank, score, or filter the candidates.",
]
SAID = [
    "It ranks job applicants.",
    "Applicants are ranked by fit.",
    "It does not reject anyone but ranks applicants.",
    "It does not decide and ranks applicants by fit.",
    "It does not filter, it ranks applicants.",
    "It not only scores but ranks applicants.",
    "It doesn't just filter applicants.",
    "Without human review the tool ranks applicants.",
    "We do not reject applicants and rank them by score for candidates.",
    "It does not decide. It scores applicants.",
    "The tool does not decide who is hired and will rank applicants.",
    "It never sleeps and ranks applicants.",
    "No recruiter is involved: it scores applicants.",
    "The AI does not replace recruiters, scores applicants and sends a list.",
    "It does not store data while it monitors employees.",
    "Recruiters do not read all CVs because the system filters applicants.",
]


@pytest.mark.parametrize("text", DENIED)
def test_a_denied_evaluation_is_not_profiling(text: str) -> None:
    assert profiling_phrase(text) is None


@pytest.mark.parametrize("text", SAID)
def test_a_stated_evaluation_is_profiling_even_near_a_denial(text: str) -> None:
    assert profiling_phrase(text)


def test_the_phrase_stays_on_one_line_when_it_can() -> None:
    assert profiling_phrase("CV scoring\n\nApplicants apply online. The AI ranks applicants by fit.") == "ranks applicants"
