import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

// Only the public investigation and private capture metadata live here.
// Durable owns its execution checkpoints in each case directory.
export function openStore(dir) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(dir, "investigations.sqlite"));
  db.exec(
    "CREATE TABLE IF NOT EXISTS investigations(id TEXT PRIMARY KEY,data TEXT NOT NULL)",
  );
  const select = db.prepare("SELECT data FROM investigations WHERE id=?");
  const save = db.prepare("INSERT OR REPLACE INTO investigations VALUES (?,?)");
  const drop = db.prepare("DELETE FROM investigations WHERE id=?");
  const all = db.prepare(
    "SELECT id,json_extract(data,'$.provider') provider,json_extract(data,'$.title') title,json_extract(data,'$.updatedAt') updatedAt,json_extract(data,'$.status') status FROM investigations ORDER BY updatedAt DESC",
  );
  return {
    load(id) {
      const row = select.get(id);
      if (!row) throw Error("Unknown investigation");
      return JSON.parse(row.data);
    },
    list: () => all.all(),
    save: (value) => save.run(value.id, JSON.stringify(value)),
    drop: (id) => drop.run(id),
    close: () => db.close(),
  };
}
export function snapshot({
  documents,
  operations,
  pendingInput,
  intake,
  modelPending,
  ...data
}) {
  return JSON.parse(JSON.stringify(data));
}
export function append(state, event) {
  const at = new Date().toISOString();
  const entry = {
    id: "e" + state.events.length,
    actor: "investigator",
    ...event,
    at,
  };
  state.events.push(entry);
  state.updatedAt = at;
  return entry;
}
export function node(state, id) {
  const found = state.events.find((e) => e.id === id);
  if (!found) throw Error("Unknown item " + id);
  return found;
}
export function register(state, parent, doc, id) {
  const source = append(state, {
    id,
    type: "source",
    title: doc.title || doc.url,
    detail: doc.text,
    actor: "reader",
    parent,
    url: doc.url,
    sha256: doc.sha256,
    capturedAt: doc.at,
    fromCase: doc.fromCase,
    fromSource: doc.fromSource,
    origin: doc.origin,
    cost: doc.cost,
  });
  if (doc.key)
    source.original = "/api/cases/" + state.id + "/original/" + source.id;
  state.documents[source.id] = doc;
  return source;
}
