// Build/eval-time only: a canonical dump of a Relate graph, used to prove that
// the batched load plan builds exactly the graph the reference statements do.
const read = (db, query) => {
  const envelope = JSON.parse(db.execute(query, null));
  if (envelope.error) throw new Error(`Graph dump query failed: ${envelope.error}`);
  return envelope.rows;
};

export function dumpGraph(db) {
  // Internal ids are part of the dump: storage order decides index build order
  // and tie order, so the plan must create nodes and edges in the same order.
  const nodes = read(db, 'MATCH (n) RETURN id(n) AS id, labels(n) AS labels, keys(n) AS keys, '
    + 'properties(n) AS properties, [k IN keys(n) | valueType(n[k])] AS types ORDER BY id');
  const relationships = read(db, 'MATCH (a)-[r]->(b) RETURN id(r) AS id, type(r) AS type, id(a) AS start, '
    + 'id(b) AS end, keys(r) AS keys, properties(r) AS properties, [k IN keys(r) | valueType(r[k])] AS types ORDER BY id');
  const schema = {};
  for (const query of ['SHOW INDEXES', 'SHOW CONSTRAINTS']) {
    const envelope = JSON.parse(db.execute(query, null));
    schema[query] = envelope.error ? { error: envelope.error } : envelope.rows;
  }
  return { nodes, relationships, schema };
}
