"""Read-only subset of relate-db 1.5.0 over the Relate WASM wire API.

The local engine owns one legal graph per warm instance. It cannot open or write
other databases (including audit stores). No mutable database is exposed to Jira
input. The host executes the exact Cypher used by the native classifier.
"""
from __future__ import annotations

from datetime import date, datetime
from dataclasses import dataclass
import json
from pathlib import Path as FilePath
import re
from actpath_relate_host import execute, store_path

__version__ = "1.5.0"


class Error(Exception):
    pass


class ResultNotSingleError(Error):
    pass


class _Properties:
    def __getitem__(self, key):
        return self.properties[key]

    def get(self, key, default=None):
        return self.properties.get(key, default)

    def keys(self):
        return self.properties.keys()

    def items(self):
        return self.properties.items()

    def data(self):
        return dict(self.properties)

    to_dict = data


class Node(_Properties):
    def __init__(self, value):
        self.id = value["id"]
        self.element_id = f"4:rl-id:n{self.id}"
        self.labels = list(value["labels"])
        self.properties = _convert(value["properties"])


class Relationship(_Properties):
    def __init__(self, value):
        self.id = value["id"]
        self.element_id = f"5:rl-id:r{self.id}"
        self.type = value["type"]
        self.start = self.start_node = value["start_node"]
        self.end = self.end_node = value["end_node"]
        self.start_node_element_id = f"4:rl-id:n{self.start_node}"
        self.end_node_element_id = f"4:rl-id:n{self.end_node}"
        self.properties = _convert(value["properties"])


class Path:
    def __init__(self, parts):
        self.nodes = [_convert(p) for p in parts if p.get("kind") == "node"]
        self.relationships = [_convert(p) for p in parts if p.get("kind") == "relationship"]


@dataclass(frozen=True)
class Duration:
    months: int
    days: int
    seconds: int
    nanoseconds: int
    iso: str

    def __str__(self):
        return self.iso

    @classmethod
    def parse(cls, value):
        match = re.fullmatch(
            r"(?P<sign>-)?P(?:(?P<years>-?\d+)Y)?(?:(?P<months>-?\d+)M)?"
            r"(?:(?P<weeks>-?\d+)W)?(?:(?P<days>-?\d+)D)?(?:T(?:(?P<hours>-?\d+)H)?"
            r"(?:(?P<minutes>-?\d+)M)?(?:(?P<seconds>-?\d+)(?:\.(?P<nanos>\d{1,9}))?S)?)?", value)
        if not match:
            raise Error(f"Unrecognized WASM DURATION: {value!r}")
        parts = match.groupdict()
        integer = lambda key: int(parts[key] or 0)
        sign = -1 if parts['sign'] else 1
        nanos = int((parts['nanos'] or '').ljust(9, '0'))
        if (parts['seconds'] or '').startswith('-'):
            nanos = -nanos
        return cls(sign * (12 * integer('years') + integer('months')),
                   sign * (7 * integer('weeks') + integer('days')),
                   sign * (3600 * integer('hours') + 60 * integer('minutes') + integer('seconds')),
                   sign * nanos, value)


_SCALARS = (str, int, float, bool)


def _convert(value, column_type=None):
    # Fast paths (no behaviour change): without type metadata a JSON scalar is
    # returned as is, and a list of scalars cannot be a PATH or temporal list.
    # Node properties hold 512-float embeddings, so this is most of the work.
    kind = type(value)
    if column_type is None:
        if kind in _SCALARS:
            return value
        if kind is list and all(type(item) in _SCALARS for item in value):
            return list(value)
    if value is None:
        return None
    if isinstance(column_type, str):
        column_type = column_type.removesuffix(" NOT NULL")
    if column_type == "DATE" and isinstance(value, str):
        return date.fromisoformat(value)
    if column_type == "DATETIME" and isinstance(value, str):
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    if column_type == "DURATION" and isinstance(value, str):
        return Duration.parse(value)
    if isinstance(value, dict):
        if value.get("kind") == "node":
            return Node(value)
        if value.get("kind") == "relationship":
            return Relationship(value)
        return {key: _convert(item) for key, item in value.items()}
    if isinstance(value, list):
        if isinstance(column_type, list):
            if len(column_type) != len(value):
                raise Error("WASM list type metadata length differs")
            return [_convert(item, kind.removesuffix(" NOT NULL")) for item, kind in zip(value, column_type)]
        if column_type == "PATH" or (len(value) >= 3 and all(isinstance(item, dict) for item in value)
                                     and all(item.get("kind") == ("relationship" if i % 2 else "node")
                                             for i, item in enumerate(value))):
            return Path(value)
        # Rich metadata, when supplied, takes precedence over guessing from a
        # string. Relate 1.5 wire often emits bare LIST: its ISO-looking strings
        # are ambiguous and cannot safely be converted without a type probe.
        typed = re.fullmatch(r"LIST[<\[](.+)[>\]]", column_type or '')
        return [_convert(item, typed.group(1) if typed else None) for item in value]
    return value


class Record(dict):
    def data(self):
        return dict(self)


class Result:
    def __init__(self, envelope, list_types=None):
        self.columns = envelope["columns"]
        types = envelope.get("columnTypes") or [None] * len(self.columns)
        self.rows = [Record((column, _convert(row.get(column), (list_types or {}).get((i, column), kind)))
                            for column, kind in zip(self.columns, types))
                     for i, row in enumerate(envelope["rows"])]
        self.position = 0

    def fetch(self, count):
        rows = self.rows[self.position:self.position + count]
        self.position += len(rows)
        return rows

    def fetchall(self):
        return self.fetch(len(self.rows) - self.position)

    def fetchone(self):
        rows = self.fetch(1)
        return rows[0] if rows else None

    def single(self):
        rows = self.fetchall()
        if len(rows) != 1:
            raise ResultNotSingleError(f"expected exactly one row, got {len(rows)}")
        return rows[0]

    def keys(self):
        return list(self.columns)

    def data(self):
        return [row.data() for row in self.fetchall()]

    def __iter__(self):
        return iter(self.fetchall())


# Match complete Cypher literals/comments/quoted identifiers before parameter
# tokens, so typed date parameters cannot rewrite text inside one of them.
_TOKENS = re.compile(r"'(?:\\.|[^'\\])*'|\"(?:\\.|[^\"\\])*\"|`(?:``|[^`])*`|//[^\n]*|/\*[\s\S]*?\*/|\$([A-Za-z_][A-Za-z0-9_]*)")


def _parameter_values(query, params):
    typed = {}
    values = dict(params or {})
    for key, value in values.items():
        if isinstance(value, datetime):
            typed[key] = 'datetime'
            values[key] = value.isoformat()
        elif isinstance(value, date):
            typed[key] = 'date'
            values[key] = value.isoformat()
        elif isinstance(value, Duration):
            typed[key] = 'duration'
            values[key] = str(value)
    query = _TOKENS.sub(lambda m: f"{typed[m.group(1)]}({m.group(0)})" if m.group(1) in typed else m.group(0), query)
    return query, json.dumps(values) if values else None



_TEMPORAL_STRING = re.compile(r"^(?:-?P(?=\d|T|-)|\d{4}-\d{2}-\d{2}(?:$|T))")


def _list_types(query, params, envelope):
    # The 1.5 wire reports LIST without element metadata. Probe the actual
    # valueType of each ambiguous element; never infer DATE from a text string.
    columns = [column for column, kind in zip(envelope["columns"], envelope.get("columnTypes") or [])
               if kind == "LIST" and any(isinstance(row.get(column), list) and
                    any(isinstance(v, str) and _TEMPORAL_STRING.match(v) for v in row[column])
                    for row in envelope["rows"])]
    if not columns:
        return {}
    aliases = {}
    projections = []
    for i, column in enumerate(columns):
        alias = f"__actpath_list_type_{i}"
        while alias in envelope["columns"]:
            alias += "_"
        aliases[column] = alias
        identifier = "`" + column.replace("`", "``") + "`"
        projections.append(f"CASE WHEN {identifier} IS NULL THEN null ELSE [item IN {identifier} | valueType(item)] END AS {alias}")
    probe = json.loads(execute("CALL { " + query + " } RETURN *, " + ", ".join(projections), params))
    if probe.get("error") or len(probe["rows"]) != len(envelope["rows"]):
        raise Error("Could not resolve temporal list metadata")
    out = {}
    for i, (row, typed) in enumerate(zip(envelope["rows"], probe["rows"])):
        if any(row.get(c) != typed.get(c) for c in envelope["columns"]):
            raise Error("Temporal list type probe changed result order or contents")
        for column, alias in aliases.items():
            out[i, column] = typed[alias]
    return out


class Connection:
    autocommit = True

    def __init__(self, database, read_only=False, preview=None):
        self.closed = False
        self.probe = database == ':memory:'
        if preview not in (None, 'hybrid-search'):
            raise Error(f"Unsupported preview: {preview}")
        if not self.probe and (str(FilePath(database).resolve()) != str(store_path) or not read_only):
            raise Error("The local engine only reads its bundled legal graph")

    def execute(self, query, params=None):
        if self.closed or self.probe:
            raise Error("Connection is closed or is a preview probe")
        clauses = _TOKENS.sub(" ", query)
        if re.search(r"\b(CREATE|MERGE|DELETE|DETACH|SET|REMOVE|DROP|ALTER|LOAD|FOREACH)\b|;", clauses, re.I):
            raise Error("The local legal graph is read-only")
        query, wire_params = _parameter_values(query, params)
        envelope = json.loads(execute(query, wire_params))
        if envelope.get("error"):
            raise Error(envelope["error"])
        return Result(envelope, _list_types(query, wire_params, envelope))

    def commit(self):
        pass

    def rollback(self):
        pass

    def close(self):
        self.closed = True

    def __enter__(self):
        return self

    def __exit__(self, *_exc):
        self.close()


def connect(database=':memory:', *, read_only=False, preview=None):
    return Connection(database, read_only, preview)
