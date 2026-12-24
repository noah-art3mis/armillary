import type { Store, Summary } from "../../application/session.ts";
import type { Investigation, InvestigationEvent } from "../../domain/events.ts";
import { thumbnail } from "../../projections/graph.ts";
import { PublicError } from "../../domain/rejection.ts";
import { restoreHistory } from "../../domain/history.ts";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

// Bump when restoration or any persisted projection changes.
const projectionVersion = 2;

function transaction(db: DatabaseSync, write: () => void) {
  db.exec("BEGIN IMMEDIATE");
  try {
    write();
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

// Retain the edges needed for transitive publication cutoffs, even across
// intermediate actions, and the fields used to identify current assertions.
// Never duplicate source bodies, observations or tool transcripts in the index.
function searchHistory(events: InvestigationEvent[]) {
  if (!events.some((e) => e.type === "assertion")) return [];
  return events.map((e) => ({
    id: e.id,
    type: e.type,
    parent: e.parent,
    links: e.links,
    status: e.status,
    actor: e.actor,
    intent: e.intent,
    duringRun: e.duringRun,
    publishedDate: e.publishedDate,
    resolves: e.resolves,
    checks: e.checks?.map(({ target, scope }) => ({ target, scope })),
    scopes: e.scopes?.map(({ frame, missing }) => ({ frame, missing })),
    ...(e.type === "note" && e.title === "Investigator" && { title: e.title }),
    ...(e.type === "assertion" && {
      title: e.title,
      frame: e.frame,
      roles: e.roles,
      missing: e.missing,
    }),
  }));
}

// Only the public investigation and private capture metadata live here.
// Durable owns its execution checkpoints in each case directory.
export function openStore(dir: string): Store {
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
  function project({
    provider,
    title,
    updatedAt,
    status,
    events,
  }: Investigation) {
    const state = restoreHistory({
      status,
      events: events.map((e) => ({ ...e })),
    });
    return [
      JSON.stringify({ provider, title, updatedAt, status: state.status }),
      JSON.stringify(thumbnail(state.events)),
      JSON.stringify(searchHistory(state.events)),
    ];
  }
  let index: ReturnType<DatabaseSync["prepare"]>;
  try {
    transaction(db, () => {
      const columns = db.prepare("PRAGMA table_info(case_index)").all();
      if (!columns.some(({ name }) => name === "version")) {
        db.exec(
          "ALTER TABLE case_index ADD COLUMN version INTEGER NOT NULL DEFAULT 0",
        );
      }
      if (!columns.some(({ name }) => name === "events")) {
        db.exec("ALTER TABLE case_index ADD COLUMN events TEXT");
      }
      index = db.prepare(
        "INSERT OR REPLACE INTO case_index(id,version,summary,graph,events) VALUES(?,?,?,?,?)",
      );
      const stale = db.prepare(`
        WITH stale AS MATERIALIZED (
          SELECT i.id FROM investigations i LEFT JOIN case_index c ON i.id=c.id
          WHERE c.version IS NULL OR c.version<>? OR c.events IS NULL
        )
        SELECT i.id,i.data FROM stale JOIN investigations i USING(id)
      `);
      for (const { id, data } of stale.iterate(projectionVersion))
        index.run(
          id,
          projectionVersion,
          ...project(JSON.parse(data as string)),
        );
    });
  } catch (error) {
    db.close();
    throw error;
  }
  const drop = db.prepare("DELETE FROM investigations WHERE id=?");
  const all = db.prepare(
    "SELECT id,summary,CASE WHEN ? THEN graph END graph FROM case_index ORDER BY json_extract(summary,'$.updatedAt') DESC",
  );
  const histories = db.prepare(
    "SELECT id,summary,events FROM case_index WHERE id != ? ORDER BY json_extract(summary,'$.updatedAt') DESC",
  );
  return {
    histories: (except) =>
      histories.all(except).map(({ id, summary, events }) => ({
        id: id as string,
        ...(JSON.parse(summary as string) as Omit<Summary, "id">),
        events: JSON.parse(events as string) as InvestigationEvent[],
      })),
    ids: () =>
      db
        .prepare("SELECT id FROM investigations ORDER BY id")
        .all()
        .map((row) => row.id as string),
    load(id) {
      const row = select.get(id);
      if (!row)
        throw new PublicError("Investigation not found.", "case_missing");
      return restoreHistory(JSON.parse(row.data as string) as Investigation);
    },
    titles: () =>
      db
        .prepare(
          "SELECT id,json_extract(summary,'$.title') title FROM case_index",
        )
        .all() as { id: string; title: string }[],
    list: ({ includeGraphs = false } = {}) =>
      all.all(Number(includeGraphs)).map(({ id, summary, graph }) => ({
        id: id as string,
        ...(JSON.parse(summary as string) as Omit<Summary, "id">),
        ...(graph ? { graph: JSON.parse(graph as string) } : {}),
      })),
    save(value) {
      const data = JSON.stringify(value);
      const fields = project(value);
      transaction(db, () => {
        save.run(value.id, data);
        index.run(value.id, projectionVersion, ...fields);
      });
    },
    drop: (id) => drop.run(id),
    close: () => db.close(),
  };
}
