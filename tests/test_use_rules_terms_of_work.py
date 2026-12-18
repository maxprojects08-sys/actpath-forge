"""Annex III 4(b) "terms of work-related relationships" must be about the workers' own terms."""
import pytest

from actpath.use_rules import affirmative_uses, rule_points


@pytest.mark.parametrize("text", [
    "The app sets compensation for customers whose deliveries by our drivers were late.",
    "Our HR chatbot answers questions about pay bands for employees.",
])
def test_customer_compensation_is_not_a_term_of_work(text):
    assert "4(b)" not in rule_points(affirmative_uses(text))


@pytest.mark.parametrize("text", [
    "It proposes pay bands for employees.",
    "The tool recommends compensation for each employee in the annual review.",
    "It sets employee compensation for the workforce.",
])
def test_worker_compensation_is_a_term_of_work(text):
    assert "4(b)" in rule_points(affirmative_uses(text))
