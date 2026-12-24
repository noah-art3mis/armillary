import { thumbnail } from "../../projections/graph.js";
import { PublicError } from "../../domain/rejection.js";
import { restoreHistory } from "../../domain/history.js";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

// Increment when restored history or thumbnail rules change.
const caseIndexVersion = 1;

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
  let index;
  try {
    db.exec("BEGIN IMMEDIATE");
    try {
      const columns = db.prepare("PRAGMA table_info(case_index)").all();
      if (!columns.some(({ name }) => name === "version")) {
        // Older installations omit this column when writing their projections.
        db.exec(
          "ALTER TABLE case_index ADD COLUMN version INTEGER NOT NULL DEFAULT 0",
        );
      }
      index = db.prepare(
        "INSERT OR REPLACE INTO case_index(id,summary,graph,version) VALUES(?,?,?,?)",
      );
      // Fix the set of rows to rebuild before replacing any of them.
      const stale = db.prepare(`
        WITH stale AS MATERIALIZED (
          SELECT i.id FROM investigations i LEFT JOIN case_index c ON i.id=c.id
          WHERE c.version IS NULL OR c.version<>?
        )
        SELECT i.id,i.data FROM stale JOIN investigations i USING(id)
      `);
      for (const { id, data } of stale.iterate(caseIndexVersion)) {
        index.run(id, ...project(JSON.parse(data)), caseIndexVersion);
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  } catch (error) {
    db.close();
    throw error;
  }
  const drop = db.prepare("DELETE FROM investigations WHERE id=?");
  const all = db.prepare(
    "SELECT id,summary,CASE WHEN ? THEN graph END graph FROM case_index ORDER BY json_extract(summary,'$.updatedAt') DESC",
  );
  const histories = db.prepare(
    "SELECT i.id,c.summary,json_extract(i.data,'$.events') events FROM investigations i JOIN case_index c ON i.id=c.id WHERE i.id != ? ORDER BY json_extract(c.summary,'$.updatedAt') DESC",
  );
  return {
    histories: (except) =>
      histories
        .all(except)
        .map(({ id, summary, events }) =>
          restoreHistory({
            id,
            ...JSON.parse(summary),
            events: JSON.parse(events),
          }),
        ),
    ids: () =>
      db
        .prepare("SELECT id FROM investigations ORDER BY id")
        .all()
        .map((row) => row.id),
    load(id) {
      const row = select.get(id);
      if (!row)
        throw new PublicError("Investigation not found.", "case_missing");
      return restoreHistory(JSON.parse(row.data));
    },
    titles: () =>
      db
        .prepare(
          "SELECT id,json_extract(summary,'$.title') title FROM case_index",
        )
        .all(),
    list: ({ includeGraphs = false } = {}) =>
      all.all(Number(includeGraphs)).map(({ id, summary, graph }) => ({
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
        index.run(value.id, ...fields, caseIndexVersion);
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
