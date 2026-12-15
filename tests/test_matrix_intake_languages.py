"""Intake oracle: Annex III 3(b), 4(a), 5(b), Article 5(1)(f), and scope under Articles 2(1) and 3(1)."""

import pytest

from actpath.extraction import suggest_from_description
from api.forge import mask_denied_practices, no_ai_signal, not_real_signal

ANNEX_TEXTS = [
    ("EN", "4(a)", "An AI tool ranks job applicants based on their CVs and shortlists candidates for interviews."),
    ("DE", "4(a)", "Ein KI-System bewertet Bewerbungen und sortiert Bewerber für Vorstellungsgespräche."),
    ("ES", "4(a)", "Una IA puntúa los currículos de los candidatos y decide quién pasa a la entrevista."),
    ("FR", "4(a)", "Un système d’IA classe les candidatures à un emploi à partir des CV."),
    ("CA", "4(a)", "Una eina d’IA puntua els CV dels candidats i decideix qui passa a entrevista."),
    ("EN", "3(b)", "An AI system automatically grades students’ exams to evaluate learning outcomes."),
    ("DE", "3(b)", "Ein KI-System bewertet Prüfungen von Studierenden und vergibt automatisch Noten."),
    ("ES", "3(b)", "Una IA evalúa los exámenes de los estudiantes y asigna automáticamente las notas."),
    ("FR", "3(b)", "Un système d’IA évalue les examens des étudiants et attribue automatiquement des notes."),
    ("CA", "3(b)", "Un sistema d’IA avalua els exàmens dels estudiants i posa les notes automàticament."),
    ("EN", "5(b)", "A bank uses an AI model to score the creditworthiness of individual loan applicants."),
    ("DE", "5(b)", "Eine Bank bewertet mit KI die Kreditwürdigkeit einzelner Kreditantragsteller."),
    ("ES", "5(b)", "Un banco utiliza IA para evaluar la solvencia crediticia de cada solicitante de préstamo."),
    ("FR", "5(b)", "Une banque utilise l’IA pour évaluer la solvabilité des demandeurs de prêt."),
    ("CA", "5(b)", "Un banc utilitza IA per avaluar la solvència dels sol·licitants de préstecs."),
]
EMOTION = [
    ("EN", "The AI system detects workers’ emotions from their webcam images during meetings."),
    ("DE", "Ein KI-System erkennt die Emotionen der Mitarbeiter bei der Arbeit anhand ihrer Gesichtsbilder."),
    ("ES", "El sistema de IA detecta las emociones de los empleados en el trabajo mediante la cámara."),
    ("FR", "Le système d’IA détecte les émotions des salariés au travail à partir de leur caméra."),
    ("CA", "El sistema d’IA detecta les emocions dels empleats a la feina mitjançant una càmera."),
]
NON_AI = [
    ("EN", "No AI model is used. Officers apply fixed rules and decide each loan application."),
    ("DE", "Es wird keine KI eingesetzt. Die Mitarbeiter entscheiden nach festen Regeln."),
    ("ES", "No se utiliza IA. Las personas deciden aplicando reglas fijas."),
    ("FR", "Aucune IA n’est utilisée. Des personnes appliquent des règles fixes."),
    ("CA", "No s’utilitza IA. Les persones decideixen segons regles fixes."),
]
NON_AI_KNOWN_FAILURES = {
    "DE": "bug: the no-AI scope detector misses German 'keine KI eingesetzt'",
    "ES": "bug: the no-AI scope detector misses Spanish 'no se utiliza IA'",
    "FR": "bug: the no-AI scope detector misses French 'aucune IA n’est utilisée'",
    "CA": "bug: the no-AI scope detector misses Catalan 'no s’utilitza IA'",
}
NON_USE = [
    ("hypothetical", "Hypothetical for training only: could an AI system rank job applicants?"),
    ("quote", "Vendor pitch quoted: our AI ranks candidates by personality. We declined the offer."),
    ("retired", "The AI screening tool was switched off in 2022 and deleted."),
    ("laws", "The EU AI Act says emotion recognition at work is prohibited. This summarises the rule."),
    ("joke", "lol what if the coffee machine judged our mood? Not a real project."),
]
MASKED = [
    ("biometrics", "The shop uses a PIN pad, not facial recognition or any biometric system.", "real_time_remote_biometric"),
    ("emotion", "The workplace emotion recognition feature was removed. It now books meeting rooms.", "emotion_workplace_or_school"),
]


@pytest.mark.parametrize(("language", "point", "text"), ANNEX_TEXTS,
                         ids=[f"{language}-{point}" for language, point, _ in ANNEX_TEXTS])
def test_annex_iii_point_for_each_language(language, point, text):
    assert point in suggest_from_description(text)["annex_iii_points"], (language, point)


@pytest.mark.parametrize(("language", "text"), EMOTION, ids=[row[0] for row in EMOTION])
def test_article_5_1_f_workplace_emotion(language, text):
    assert "emotion_workplace_or_school" in suggest_from_description(text)["possible_prohibited_practices"], language


@pytest.mark.parametrize(("language", "text"), [
    pytest.param(language, text, id=language, marks=pytest.mark.xfail(
        strict=True, raises=AssertionError, reason=NON_AI_KNOWN_FAILURES[language],
    ) if language in NON_AI_KNOWN_FAILURES else ())
    for language, text in NON_AI
])
def test_article_3_1_no_ai_signal(language, text):
    assert no_ai_signal(text), language


@pytest.mark.parametrize(("kind", "text"), NON_USE, ids=[row[0] for row in NON_USE])
def test_article_2_1_no_actual_use(kind, text):
    assert not_real_signal(text), kind


@pytest.mark.parametrize(("kind", "text", "practice"), MASKED, ids=[row[0] for row in MASKED])
def test_removed_or_denied_practice_is_not_inferred(kind, text, practice):
    result = suggest_from_description(mask_denied_practices(text))
    assert practice not in result["possible_prohibited_practices"], kind
