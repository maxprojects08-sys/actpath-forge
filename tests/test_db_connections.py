"""The API keeps its Relate connections open between requests, but never more of them than fit in its memory."""

from __future__ import annotations

from threading import Thread
from typing import Any

import anyio
from anyio import to_thread

from actpath.db import cached_reads, read_connection
from actpath.retrieval import DEFAULT_DATABASE
from api.index import WORKER_THREADS, cache_relate_reads_for_request


def _read(seen: list[Any]) -> None:
    with cached_reads(), read_connection(DEFAULT_DATABASE) as connection:
        assert connection.execute("RETURN 1 AS one").fetchall() == [{"one": 1}]
        seen.append(connection)


def test_a_worker_thread_reuses_its_connection_and_closes_it_when_it_ends() -> None:
    seen: list[Any] = []
    still_open: list[bool] = []

    def work() -> None:
        _read(seen)
        _read(seen)
        still_open.append(not seen[0].closed)

    thread = Thread(target=work)
    thread.start()
    thread.join()
    assert seen[0] is seen[1]
    assert still_open == [True]
    assert seen[0].closed


def test_the_server_never_runs_more_threads_than_its_memory_allows() -> None:
    async def threads_allowed() -> float:
        async def call_next(_request: Any) -> float:
            return to_thread.current_default_thread_limiter().total_tokens

        return await cache_relate_reads_for_request(None, call_next)  # type: ignore[arg-type]

    assert anyio.run(threads_allowed) == WORKER_THREADS
