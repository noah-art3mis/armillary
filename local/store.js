import { mapEvents } from "./web/events.js";
import { annualReportTitle } from "../live/documents.js";
import { restoreHistory } from "./history.js";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

function thumbnail(events) {
  const cards = mapEvents(events, new Set());
  const indexes = new Map(Object.keys(cards).map((id, i) => [id, i]));
  return Object.values(cards).map((c) => [
    indexes.get(c.parent) ?? -1,
    c.kind,
    c.inactive ? null : (c.verdict ?? c.stance ?? null),
  ]);
}

// Only the public investigation and private capture metadata live here.
// Durable owns its execution checkpoints in each case directory.
export function openStore(dir) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(dir, "investigations.sqlite"));
  db.exec(
    "CREATE TABLE IF NOT EXISTS investigations(id TEXT PRIMARY KEY,data TEXT NOT NULL)",
  );
  const select = db.prepare("SELECT data FROM investigations WHERE id=?");
  // A derived index keeps large captures off the list path. Invalidate it
  // even when an older local installation writes the same library.
  db.exec(`
  CREATE TABLE IF NOT EXISTS case_index(id TEXT PRIMARY KEY,summary TEXT NOT NULL,graph TEXT NOT NULL);
  CREATE TRIGGER IF NOT EXISTS invalidate_index AFTER INSERT ON investigations BEGIN
    DELETE FROM case_index WHERE id=NEW.id;
  END;
  CREATE TRIGGER IF NOT EXISTS drop_index AFTER DELETE ON investigations BEGIN
    DELETE FROM case_index WHERE id=OLD.id;
  END;`);
  const save = db.prepare(
    "INSERT OR REPLACE INTO investigations(id,data) VALUES(?,?)",
  );
  function project({ provider, title, updatedAt, status, events }) {
    const state = restoreHistory({
      status,
      events: events.map((e) => ({ ...e })),
    });
    return [
      JSON.stringify({ provider, title, updatedAt, status: state.status }),
      JSON.stringify(thumbnail(state.events)),
    ];
  }
  const index = db.prepare(
    "INSERT INTO case_index(id,summary,graph) VALUES(?,?,?)",
  );
  for (const { id } of db
    .prepare("SELECT id FROM investigations EXCEPT SELECT id FROM case_index")
    .all()) {
    index.run(id, ...project(JSON.parse(select.get(id).data)));
  }
  const drop = db.prepare("DELETE FROM investigations WHERE id=?");
  const all = db.prepare(
    "SELECT id,summary,CASE WHEN ? THEN graph END graph FROM case_index ORDER BY json_extract(summary,'$.updatedAt') DESC",
  );
  return {
    ids: () =>
      db
        .prepare("SELECT id FROM investigations ORDER BY id")
        .all()
        .map((row) => row.id),
    load(id) {
      const row = select.get(id);
      if (!row) throw Error("Unknown investigation");
      return restoreHistory(JSON.parse(row.data));
    },
    titles: () =>
      db
        .prepare(
          "SELECT id,json_extract(summary,'$.title') title FROM case_index",
        )
        .all(),
    list: (graphs = false) =>
      all.all(Number(graphs)).map(({ id, summary, graph }) => ({
        id,
        ...JSON.parse(summary),
        ...(graph ? { graph: JSON.parse(graph) } : {}),
      })),
    save(value) {
      const data = JSON.stringify(value);
      const fields = project(value);
      db.exec("BEGIN");
      try {
        save.run(value.id, data);
        index.run(value.id, ...fields);
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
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
  const result = JSON.parse(JSON.stringify(data));
  if (result.provider === "chatgpt") result.readOnly = true;
  // Keep page breaks and visual annotations out of the investigator's raw transcript.
  const resultTitles = new Map();
  for (const event of result.events) {
    for (const hit of event.results ?? [])
      if (hit.url && hit.title && !/^https?:\/\//i.test(hit.title))
        resultTitles.set(hit.url, hit.title);
    if (event.type === "source") {
      const doc = documents[event.id];
      if (doc?.mime) event.mime = doc.mime;
      if (event.mime === "application/pdf" && /^https?:\/\//i.test(event.title))
        event.title =
          annualReportTitle(doc?.pages?.[0]) ??
          resultTitles.get(event.url) ??
          event.title;
      if (doc?.regions) event.regions = doc.regions;
      if (doc?.pages) event.pages = doc.pages;
    }
    if (event.type === "passage") {
      const pages = documents[event.parent]?.pages;
      if (pages)
        event.pageText = pages.find((page) => page.includes(event.quote));
    }
  }
  return result;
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
    publishedDate: doc.publishedDate,
    dateWarning: doc.dateWarning,
    cost: doc.cost,
  });
  if (doc.key)
    source.original = "/api/cases/" + state.id + "/original/" + source.id;
  state.documents[source.id] = doc;
  return source;
}
