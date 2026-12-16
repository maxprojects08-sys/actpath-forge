"""Spike shim: the subset of the relate-db Python API that actpath uses, over the Relate WebAssembly engine.

The JS host defines relateExecute(query, paramsJson) -> wire-envelope JSON string (RelateDb.execute).
Not production code: see forge/docs/RUNS-ON-ATLASSIAN.md, task T40.
"""
import json, datetime
from js import relateExecute  # (query, paramsJson) -> wire JSON string
__version__ = "1.5.0-wasm"
class Error(Exception): pass
class Node:
    def __init__(s, d): s.id=d["id"]; s.element_id=str(d["id"]); s.labels=list(d["labels"]); s.properties=d["properties"]
    def __getitem__(s,k): return s.properties[k]
    def get(s,k,default=None): return s.properties.get(k,default)
    def keys(s): return s.properties.keys()
    def items(s): return s.properties.items()
class Relationship:
    def __init__(s,d): s.id=d["id"]; s.type=d["type"]; s.start_node=d["start_node"]; s.end_node=d["end_node"]; s.properties=d["properties"]
    def __getitem__(s,k): return s.properties[k]
    def get(s,k,default=None): return s.properties.get(k,default)
class Path:
    def __init__(s, parts):
        s.nodes=[_conv(p) for p in parts if p.get("kind")=="node"]; s.relationships=[_conv(p) for p in parts if p.get("kind")=="relationship"]
def _conv(v, t=None):
    if t=="DATE" and isinstance(v,str): return datetime.date.fromisoformat(v)
    if t=="DATETIME" and isinstance(v,str): return datetime.datetime.fromisoformat(v.replace("Z","+00:00"))
    if isinstance(v,dict):
        k=v.get("kind")
        if k=="node": return Node(v)
        if k=="relationship": return Relationship(v)
        return {a:_conv(b) for a,b in v.items()}
    if isinstance(v,list):
        if t=="PATH": return Path(v)
        return [_conv(x) for x in v]
    return v
class Record(dict):
    def data(s): return dict(s)
class Result:
    def __init__(s, env):
        s.columns=env["columns"]; types=env.get("columnTypes") or [None]*len(s.columns)
        s._rows=[Record((c,_conv(r.get(c),t)) for c,t in zip(s.columns,types)) for r in env["rows"]]
    def fetchall(s): return list(s._rows)
    def fetchone(s): return s._rows[0] if s._rows else None
    def single(s): return s._rows[0] if s._rows else None
    def keys(s): return s.columns
    def data(s): return [dict(r) for r in s._rows]
    def __iter__(s): return iter(s._rows)
def _p(v):
    if isinstance(v,(datetime.date,datetime.datetime)): return v.isoformat()
    raise TypeError(type(v))
class Connection:
    autocommit=True
    def __init__(s,*a,**k): s.closed=False
    def execute(s,q,params=None):
        env=json.loads(relateExecute(q, json.dumps(params, default=_p) if params else None))
        if env.get("error"): raise Error(env["error"])
        return Result(env)
    def commit(s): pass
    def rollback(s): pass
    def close(s): s.closed=True
    def __enter__(s): return s
    def __exit__(s,*a): s.close()
def connect(*a,**k): return Connection()
