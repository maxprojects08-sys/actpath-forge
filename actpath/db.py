"""Process-local, worker-thread read-only Relate connections for API hot paths."""

from __future__ import annotations

from contextlib import contextmanager
from contextvars import ContextVar
from functools import lru_cache
from pathlib import Path
from threading import RLock, local
from typing import Any, Iterator
from weakref import WeakSet

import relate

_LOCK = RLock()
_CONNECTIONS: WeakSet[Any] = WeakSet()
_LOCAL = local()
_CACHE_READS: ContextVar[bool] = ContextVar("actpath_cache_reads", default=False)
# A connection with an open (to-be-rolled-back) transaction that serves every read of one store path.
_ROUTED: ContextVar[tuple[str, Any] | None] = ContextVar("actpath_routed_connection", default=None)


class _ThreadConnections(dict[str, Any]):
    """The open connections of one worker thread, closed when that thread ends.

    The server stops worker threads that had nothing to do for ten seconds and starts new ones for the next requests.
    A connection only works on the thread that opened it and holds its own copy of the graph, so one that outlives its
    thread is lost memory: every burst of requests added about 250 MB, until the function ran out.
    """

    def __del__(self) -> None:
        for connection in self.values():
            try:
                connection.close()
            except Exception:  # pragma: no cover - best-effort cleanup
                pass


@contextmanager
def route_reads(database: str | Path, connection: Any) -> Iterator[None]:
    """Serve every read_connection() of `database` from `connection` in this context."""
    token = _ROUTED.set((str(Path(database).resolve()), connection))
    try:
        yield
    finally:
        _ROUTED.reset(token)


def reads_are_routed(database: str | Path) -> bool:
    """Whether reads of `database` go to a connection with changes that will be rolled back."""
    routed = _ROUTED.get()
    return routed is not None and routed[0] == str(Path(database).resolve())


@contextmanager
def cached_reads() -> Iterator[None]:
    """Enable process-cached reads for one API request/task context."""
    token = _CACHE_READS.set(True)
    try:
        yield
    finally:
        _CACHE_READS.reset(token)


# Relate 1.5 ships native hybrid fusion (SEARCH ... COMBINE ... USING WRRF) as a typed preview opt-in.
HYBRID_SEARCH_PREVIEW = "hybrid-search"


@lru_cache(maxsize=1)
def read_preview() -> str | None:
    """Preview features enabled on read connections, or None if this engine rejects the name.

    A rejected preview name fails the open (fail-closed), so it is probed once on an in-memory store.
    """
    try:
        relate.connect(":memory:", preview=HYBRID_SEARCH_PREVIEW).close()
    except relate.Error:
        return None
    return HYBRID_SEARCH_PREVIEW


@contextmanager
def read_connection(database: str | Path) -> Iterator[Any]:
    """Reuse API read connections; close ad-hoc/test connections at context exit."""
    key = str(Path(database).resolve())
    routed = _ROUTED.get()
    if routed is not None and routed[0] == key:
        yield routed[1]
        return
    if not _CACHE_READS.get():
        with relate.connect(key, read_only=True, preview=read_preview()) as connection:
            yield connection
        return
    connections: _ThreadConnections | None = getattr(_LOCAL, "connections", None)
    if connections is None:
        connections = _LOCAL.connections = _ThreadConnections()
    cached_connection: Any = connections.get(key)
    if cached_connection is None:
        cached_connection = relate.connect(key, read_only=True, preview=read_preview())
        connections[key] = cached_connection
        with _LOCK:
            _CONNECTIONS.add(cached_connection)
    yield cached_connection


def clear_read_connections() -> None:
    """Close and clear cached connections (used by tests and process shutdown)."""
    with _LOCK:
        for connection in list(_CONNECTIONS):
            try:
                connection.close()
            except Exception:  # pragma: no cover - best-effort cleanup
                pass
        _CONNECTIONS.clear()
        _LOCAL.connections = _ThreadConnections()
