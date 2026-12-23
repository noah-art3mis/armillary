import { PublicError } from "../../domain/rejection.js";
import { restoreHistory } from "../../domain/history.js";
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
        throw new PublicError("Investigation not found.", "case_missing");
      return restoreHistory(JSON.parse(row.data));
    },
    list: ({ includeEvents = false } = {}) =>
      all.all(includeEvents ? 1 : 0).map(({ events, ...summary }) => {
        if (events) {
          const state = restoreHistory({
            status: summary.status,
            events: JSON.parse(events),
          });
          summary.status = state.status;
          if (includeEvents) summary.events = state.events;
        }
        return summary;
      }),
    save: (value) => save.run(value.id, JSON.stringify(value)),
    drop: (id) => drop.run(id),
    close: () => db.close(),
  };
}
