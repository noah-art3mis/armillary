import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { openStore } from "./investigations.js";

function seedLegacyIndex(db) {
  const events = [
    { id: "claim", type: "claim", title: "Departures fell" },
    { id: "f", type: "finding", parent: "claim", relation: "supports" },
    {
      id: "report",
      type: "report",
      parent: "claim",
      links: ["f"],
      classification: "Supported",
    },
    {
      id: "q",
      type: "question",
      parent: "claim",
      scopes: [{ frame: "comparison", missing: ["baseline"] }],
    },
  ];
  const summary = { title: events[0].title, status: "done" };
  const graph = [
    [-1, "Main claim", null],
    [0, "Finding", "supports"],
    [0, "Verdict", "Supported"],
    [0, "Question", null],
  ];
  const data = JSON.stringify({ id: "abc", ...summary, events });
  db.exec(`
    CREATE TABLE investigations(id TEXT PRIMARY KEY,data TEXT NOT NULL);
    CREATE TABLE case_index(id TEXT PRIMARY KEY,summary TEXT NOT NULL,graph TEXT NOT NULL);
  `);
  db.prepare("INSERT INTO investigations VALUES(?,?)").run("abc", data);
  db.prepare("INSERT INTO case_index VALUES(?,?,?)").run(
    "abc",
    JSON.stringify(summary),
    JSON.stringify(graph),
  );
  return { data, graph };
}

test("opening a legacy library rebuilds preexisting summaries and thumbnails", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "case-index-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "investigations.sqlite");
  const db = new DatabaseSync(path);
  const { data, graph } = seedLegacyIndex(db);
  db.close();

  const store = openStore(dir);
  try {
    assert.equal(store.load("abc").status, "incomplete");
    assert.deepEqual(store.list({ includeGraphs: true }), [
      {
        id: "abc",
        title: "Departures fell",
        status: "incomplete",
        graph: graph.filter(([, kind]) => kind !== "Verdict"),
      },
    ]);
    assert.equal(store.histories("other")[0].status, "incomplete");
  } finally {
    store.close();
  }
  const persisted = new DatabaseSync(path);
  t.after(() => persisted.close());
  assert.equal(
    persisted.prepare("SELECT data FROM investigations").get().data,
    data,
  );
});

test("a failed index rebuild rolls back and can be retried", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "case-index-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const db = new DatabaseSync(join(dir, "investigations.sqlite"));
  t.after(() => db.close());
  seedLegacyIndex(db);
  const index = db.prepare("SELECT summary,graph FROM case_index");
  const before = index.get();
  const columns = () => db.prepare("PRAGMA table_info(case_index)").all();
  const priorColumns = columns();
  db.prepare("INSERT INTO investigations VALUES(?,?)").run("broken", "{");

  assert.throws(() => openStore(dir), SyntaxError);
  assert.deepEqual(index.get(), before);
  assert.deepEqual(columns(), priorColumns);

  db.prepare("DELETE FROM investigations WHERE id=?").run("broken");
  const store = openStore(dir);
  try {
    assert.equal(store.list()[0].status, "incomplete");
  } finally {
    store.close();
  }
});

test("reopening rebuilds a stale index row written by an older app after upgrade", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "case-index-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "investigations.sqlite");
  const db = new DatabaseSync(path);
  t.after(() => db.close());
  const { data, graph } = seedLegacyIndex(db);

  const upgraded = openStore(dir);
  try {
    assert.equal(upgraded.list()[0].status, "incomplete");
  } finally {
    upgraded.close();
  }

  db.prepare("INSERT OR REPLACE INTO investigations VALUES(?,?)").run(
    "abc",
    data,
  );
  db.prepare("INSERT INTO case_index(id,summary,graph) VALUES(?,?,?)").run(
    "abc",
    JSON.stringify({ title: "Departures fell", status: "done" }),
    JSON.stringify(graph),
  );

  const reopened = openStore(dir);
  try {
    const [row] = reopened.list({ includeGraphs: true });
    assert.equal(row.status, "incomplete");
    assert.deepEqual(row.graph, graph.filter(([, kind]) => kind !== "Verdict"));
  } finally {
    reopened.close();
  }
});
