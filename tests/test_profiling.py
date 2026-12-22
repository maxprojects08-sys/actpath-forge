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
    "It does not decide, reject or rank applicants.",
    "It does not monitor performance, score workers or rank staff.",
    "It does not involve ranking applicants.",
    "It does not involve scoring, ranking or profiling people.",
    "It does not perform any automated scoring of candidates.",
    "It is not intended for ranking applicants.",
    "It is not used for scoring, ranking or filtering applicants.",
    "We do not use AI for ranking applicants.",
    "It is not designed to assess employees.",
    "It must not score or rank candidates.",
    "It never automatically ranks applicants.",
    "It never rejects, scores or ranks applicants.",
    "The chatbot will never rate customers.",
    "It formats CVs without automatically ranking applicants.",
    "It formats CVs without influencing or ranking the candidates.",
    "It formats CVs with no automated ranking of candidates.",
    "There is no performance scoring of employees.",
    "It neither reads CVs nor ranks applicants.",
    "It books rooms and cannot track employees.",
    "It isn't scoring applicants.",
    "No applicant is ranked by the tool.",
    "No job applicants are scored.",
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
    # A comma after a denial starts a new statement unless a list with "or" goes on.
    "We use AI in hiring. It works without human input, ranking applicants by fit.",
    "It works without human input, ranking applicants by fit or skill.",
    "It works without human review, scoring and ranking applicants.",
    "It runs without a recruiter, scoring candidates overnight.",
    "Without any manual work, applicants are ranked by fit.",
    "It never sleeps, ranking applicants all night.",
    "It never sleeps, ranks applicants and mails the list.",
    "It does not wait for the recruiter, ranking applicants at once.",
    "It is not a simple filter, ranking applicants by fit.",
    "It is not a chatbot, it is a tool for ranking applicants.",
    "It does not store data, scoring applicants on the fly.",
    "It does not store CVs, ranks applicants and deletes them.",
    "It does not store CVs, recruiters rank applicants with it.",
    "There is no human in the loop, scoring candidates is automatic.",
    "No recruiter reads the CVs, ranking applicants is automatic.",
    "No human ranking of applicants is left, the model does it all.",
    "With no human input scoring applicants takes seconds.",
    "It works without human oversight scoring applicants.",
    # The denied words are about something else than the evaluation.
    "It does not need a recruiter to rank applicants.",
    "It does not require a manager to score employees.",
    "It does not wait for consent before ranking applicants.",
    "It does not ask people when scoring customers.",
    "It does not use protected attributes for ranking applicants.",
    "No human checks how applicants are scored.",
    "No matter where they live, applicants are ranked by fit.",
    "No more than ten applicants are ranked per day.",
]


@pytest.mark.parametrize("text", DENIED)
def test_a_denied_evaluation_is_not_profiling(text: str) -> None:
    assert profiling_phrase(text) is None


@pytest.mark.parametrize("text", SAID)
def test_a_stated_evaluation_is_profiling_even_near_a_denial(text: str) -> None:
    assert profiling_phrase(text)


def test_the_phrase_stays_on_one_line_when_it_can() -> None:
    assert profiling_phrase("CV scoring\n\nApplicants apply online. The AI ranks applicants by fit.") == "ranks applicants"
