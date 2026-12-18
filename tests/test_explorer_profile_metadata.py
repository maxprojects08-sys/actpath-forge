"""Compatibility checks for PROFILE metadata with or without a CLI queryType."""

import json
import subprocess
from unittest.mock import Mock, patch

import pytest

from actpath import explorer


@pytest.fixture
def profile_cli(monkeypatch):
    monkeypatch.setattr(explorer.shutil, "which", lambda _: "relate")
    run = Mock()
    monkeypatch.setattr(explorer.subprocess, "run", run)

    def respond(payload):
        run.return_value = subprocess.CompletedProcess([], 0, stdout=json.dumps(payload), stderr="")
        return run

    return respond


def test_missing_type_uses_one_read_only_explain_on_same_bounded_statement(profile_cli, tmp_path):
    payload = {"plan": {"operatorType": "ProduceResults"}, "timings": {"elapsed_ms": 3.25}}
    run = profile_cli(payload)
    database = tmp_path / "store.rl"
    with patch.object(explorer.relate, "connect") as connect:
        connection = connect.return_value.__enter__.return_value
        connection.execute.return_value.consume.return_value.query_type = "r"
        result = explorer.profile_read_only_query("RETURN 1 LIMIT 999", database)

    run.assert_called_once()
    args = run.call_args.args[0]
    assert args[args.index("--database") + 1] == str(database.resolve())
    assert "--read-only" in args
    assert args[-1] == "PROFILE RETURN 1 LIMIT 200"
    connect.assert_called_once_with(str(database.resolve()), read_only=True)
    assert connection.statement_timeout == 5
    connection.execute.assert_called_once_with("EXPLAIN RETURN 1 LIMIT 200")
    assert result == {**payload, "query_type": "r"}


def test_missing_type_is_classified_by_real_native_planner_without_cli_install(profile_cli, tmp_path):
    database = tmp_path / "probe.rl"
    with explorer.relate.connect(str(database)) as connection:
        connection.execute("CREATE (:Probe {name: 'sample'})")
    run = profile_cli({"plan": {"operatorType": "ProduceResults"}})
    result = explorer.profile_read_only_query("MATCH (p:Probe) RETURN p.name", database)
    run.assert_called_once()
    assert result["query_type"] == "r"


def test_preserves_cli_type_without_another_database_open(profile_cli, tmp_path):
    run = profile_cli({"plan": {}, "queryType": "r"})
    with patch.object(explorer.relate, "connect") as connect:
        assert explorer.profile_read_only_query("RETURN 1", tmp_path / "store.rl")["query_type"] == "r"
    run.assert_called_once()
    connect.assert_not_called()


@pytest.mark.parametrize("payload", [[], {"queryType": "r"}, {"plan": {}, "queryType": "rw"}])
def test_bad_plan_or_nonread_type_cannot_trigger_a_retry(profile_cli, payload):
    run = profile_cli(payload)
    with patch.object(explorer.relate, "connect") as connect, pytest.raises(RuntimeError):
        explorer.profile_read_only_query("RETURN 1")
    run.assert_called_once()
    connect.assert_not_called()


def test_does_not_invent_a_read_type_when_native_metadata_is_absent(profile_cli):
    run = profile_cli({"plan": {}})
    with patch.object(explorer.relate, "connect") as connect:
        connection = connect.return_value.__enter__.return_value
        connection.execute.return_value.consume.return_value.query_type = None
        with pytest.raises(RuntimeError, match="read-only"):
            explorer.profile_read_only_query("RETURN 1")
    run.assert_called_once()


def test_input_validation_precedes_both_calls(profile_cli):
    run = profile_cli({"plan": {}})
    with patch.object(explorer.relate, "connect") as connect, pytest.raises(ValueError):
        explorer.profile_read_only_query("CREATE (:Probe)")
    run.assert_not_called()
    connect.assert_not_called()
