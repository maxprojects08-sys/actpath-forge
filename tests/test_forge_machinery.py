"""Machinery is in Section B of Annex I since Regulation (EU) 2026/1744, so Article 2(2) leaves no direct AI Act duties."""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from api.forge import MACHINERY_IN_SECTION_B_FROM
from api.index import app

client = TestClient(app)
NODES = {n["id"]: n for n in json.loads((Path(__file__).resolve().parents[1] / "data" / "ai_act.json").read_text())["nodes"]}
ROBOT = "An AI safety component for industrial robots that stops the robot arm when a worker comes too close"


def classify(description: str, **extra) -> dict:
    response = client.post("/api/forge/classify", json={"description": description, "role": "provider", "all_duties": True, **extra})
    assert response.status_code == 200, response.text
    return response.json()


def test_the_legal_text_lists_machinery_in_section_b() -> None:
    entry = NODES["text_anx_i_point_020"]
    assert entry["point_label"] == "21" and entry["section"].startswith("Section B")
    assert "Regulation (EU) 2023/1230" in entry["verbatim_text"] and "machinery" in entry["verbatim_text"]
    assert entry["valid_from"] == MACHINERY_IN_SECTION_B_FROM.isoformat()
    assert "Those delegated acts shall apply by 2 August 2028" in NODES["text_omnibus_art_3"]["verbatim_text"]


@pytest.mark.parametrize("text", [
    ROBOT,
    "We build an AI that stops the forklift when a pedestrian walks behind it",
    "AI camera on a press brake stops the blade when a hand is in the danger zone",
    "AI safety function that stops the conveyor belt when a worker is caught",
    "Robot lawn mower with a camera that detects pets and children and stops the blades.",
    "AI safety component of a warehouse robot with a barcode scanner that follows the health and safety rules.",
])
def test_machinery_has_no_direct_ai_act_duties(text: str) -> None:
    result = classify(text)
    assert result["verdict"]["label"] == "HIGH-RISK"
    assert "Machinery Regulation" in result["verdict"]["plain_label"] and "Section B" in result["verdict"]["plain_label"]
    assert "2023/1230" in result["verdict"]["why"] and "2026/1744" in result["verdict"]["why"]
    assert result["duties"] == result["duty_ids"] == result["deadlines"] == []
    assert result["duty_count"] == 0 and result["next_deadline"] is None


def test_before_the_amendment_machinery_was_in_section_a() -> None:
    result = classify(ROBOT, as_of="2026-07-26")
    assert "Section B" not in result["verdict"]["plain_label"] and result["duty_count"] > 10


@pytest.mark.parametrize("text", [
    "AI safety function for a passenger lift that stops the doors when a person is detected",
    "A surgical robot with AI that guides the scalpel during operations on patients",
    "Our MRI machine uses AI to find tumours in patient scans",
    "Our toy robot talks to children and is a safety component that a notified body assesses",
    # The words "medical device" and "toy" are missing in these.
    "Our MRI scanner uses AI, and a robot moves the coil.",
    "Robot for kids aged 3 to 6 with an AI safety component.",
    "Un robot quir\u00fargico con IA detecta el tumor durante la operaci\u00f3n.",
    "AI safety component for a robot that helps nurses move people.",
    "Robotic arm that inserts needles for biopsies, with an AI safety component.",
    "AI safety component of a dental robot that places crowns.",
    "Our playset robot uses an AI safety component.",
])
def test_products_with_their_own_section_a_act_keep_their_duties(text: str) -> None:
    result = classify(text)
    assert result["verdict"]["label"] == "HIGH-RISK" and "Section B" not in result["verdict"]["plain_label"]
    assert "risk_management" in result["duty_ids"]


def test_a_car_keeps_the_type_approval_wording_and_shows_no_duty_dates() -> None:
    result = classify("An AI emergency braking system for cars")
    assert "type-approval" in result["verdict"]["plain_label"]
    assert result["duty_count"] == 0 and result["deadlines"] == []


@pytest.mark.parametrize("text", [
    "Blind spot detection for coaches (AI safety component).",
    "AI safety component for school coaches and minibuses.",
    "Ships use our AI collision avoidance system to navigate at night.",
    "Ship captains get route advice from our AI, a safety component of the ship.",
])
def test_coaches_on_the_road_and_ships_at_sea_are_section_b(text: str) -> None:
    result = classify(text)
    assert "type-approval" in result["verdict"]["plain_label"] and result["duty_count"] == 0


@pytest.mark.parametrize("text", [
    "The coach's tablet shows alerts of the AI safety component.",
    "AI safety component that ships with our pressure equipment.",
])
def test_a_sports_coach_and_shipped_software_are_no_vehicles(text: str) -> None:
    assert "Section B" not in classify(text)["verdict"]["plain_label"]


@pytest.mark.parametrize("text", [
    "AI that steers the emergency brake of our delivery van",
    "AI emergency braking for our delivery vans",
    "AI safety component that stops the van when a pedestrian crosses",
    "AI that controls the emergency brake of the bus",
    "AI collision avoidance for ferries",
    "AI autopilot for a plane",
    "AI that controls the brakes of our moped",
    "AI brake assistant for motorbikes",
    "AI anti-lock braking system",
])
def test_vans_buses_planes_ferries_and_motorbikes_are_section_b(text: str) -> None:
    result = classify(text)
    assert result["verdict"]["label"] == "HIGH-RISK" and "type-approval" in result["verdict"]["plain_label"]
    assert result["duty_count"] == 0 and result["deadlines"] == []


@pytest.mark.parametrize("text", [
    "AI safety component of a lift with emergency braking",
    "AI safety component of our pressure equipment. The control plane sends its events over a service bus.",
])
def test_the_brake_of_a_lift_and_a_control_plane_are_no_vehicles(text: str) -> None:
    result = classify(text)
    assert "Section B" not in result["verdict"]["plain_label"] and "risk_management" in result["duty_ids"]
