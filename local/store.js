import { PublicError } from "../failure.js";
import { annualReportTitle } from "../live/documents.js";
import { restoreHistory } from "./history.js";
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
    `SELECT id,json_extract(data,'$.provider') provider,json_extract(data,'$.title') title,
        json_extract(data,'$.updatedAt') updatedAt,json_extract(data,'$.status') status,
        CASE WHEN ? OR json_extract(data,'$.status')='done' THEN json_extract(data,'$.events') END events
        FROM investigations ORDER BY updatedAt DESC`,
  );
  return {
    ids: () =>
      db
        .prepare("SELECT id FROM investigations ORDER BY id")
        .all()
        .map((row) => row.id),
    load(id) {
      const row = select.get(id);
      if (!row)
        throw new PublicError("Investigation not found.", "case_missing", 404);
      return restoreHistory(JSON.parse(row.data));
    },
    list: (project) =>
      all.all(project ? 1 : 0).map(({ events, ...summary }) => {
        if (events) {
          const state = restoreHistory({
            status: summary.status,
            events: JSON.parse(events),
          });
          summary.status = state.status;
          if (project) summary.graph = project(state.events);
        }
        return summary;
      }),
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
  if (!found) throw new PublicError("Unknown item " + id);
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
