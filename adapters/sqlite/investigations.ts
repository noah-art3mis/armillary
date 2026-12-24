import type { Store, Summary } from "../../application/session.ts";
import type { Investigation, InvestigationEvent } from "../../domain/events.ts";
import { thumbnail } from "../../projections/graph.ts";
import { PublicError } from "../../domain/rejection.ts";
import { restoreHistory } from "../../domain/history.ts";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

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
    ];
  }
  const index = db.prepare(
    "INSERT INTO case_index(id,summary,graph) VALUES(?,?,?)",
  );
  for (const { id } of db
    .prepare("SELECT id FROM investigations EXCEPT SELECT id FROM case_index")
    .all()) {
    index.run(id, ...project(JSON.parse(select.get(id)!.data as string)));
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
      histories.all(except).map(({ id, summary, events }) =>
        restoreHistory({
          id: id as string,
          ...(JSON.parse(summary as string) as Omit<Summary, "id">),
          events: JSON.parse(events as string) as InvestigationEvent[],
        }),
      ),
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
