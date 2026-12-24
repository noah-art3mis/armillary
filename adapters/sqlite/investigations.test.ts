import type { TestContext } from "vitest";
import { caseState } from "../../checks/fixtures/cases.ts";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "vitest";
import { openStore } from "./investigations.ts";

async function library(t: TestContext) {
  const dir = await mkdtemp(join(tmpdir(), "armillary-index-"));
  t.onTestFinished(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test("upgrading an indexed library restores verdicts in saved cards and keeps the original record", async (t) => {
  const dir = await library(t);
  const path = join(dir, "investigations.sqlite");
  const old = new DatabaseSync(path);
  const original = JSON.stringify({
    id: "abc",
    status: "done",
    title: "Was the runway closed?",
    events: [
      { id: "claim", type: "claim" },
      { id: "e1", type: "source", parent: "claim", status: "failed" },
      { id: "e2", type: "gap", parent: "e1", title: "Image unread" },
      {
        id: "e3",
        type: "report",
        parent: "claim",
        links: ["e2"],
        classification: "Not Enough Evidence",
      },
    ],
  });
  old.exec(`
    CREATE TABLE investigations(id TEXT PRIMARY KEY,data TEXT NOT NULL);
    CREATE TABLE case_index(id TEXT PRIMARY KEY,summary TEXT NOT NULL,graph TEXT NOT NULL);
    INSERT INTO case_index VALUES ('abc','{"status":"incomplete"}','[]');
  `);
  old.prepare("INSERT INTO investigations VALUES ('abc',?)").run(original);
  old.close();
  const store = openStore(dir);
  try {
    const [card] = store.list({ includeGraphs: true });
    assert.equal(card.status, "done");
    assert.equal(card.status, store.load("abc").status);
    assert.deepEqual(card.graph?.at(-1), [0, "Verdict", "Not Enough Evidence"]);
  } finally {
    store.close();
  }
  const upgraded = new DatabaseSync(path);
  try {
    assert.equal(
      upgraded.prepare("SELECT data FROM investigations").get()?.data,
      original,
    );
  } finally {
    upgraded.close();
  }
});

test("prior search keeps assertion terms, source dates and dependencies without loading the underlying captures", async (t) => {
  const dir = await library(t);
  const store = openStore(dir);
  try {
    const at = "2026-01-01T00:00:00.000Z";
    const state = caseState({
      id: "abc",
      title: "Flights",
      events: [
        { id: "claim", type: "claim", title: "Flights", at },
        {
          id: "e1",
          type: "source",
          parent: "claim",
          title: "Daily log",
          capturedAt: at,
          origin: "upload",
          at,
          detail: "PRIVATE_TEXT",
          pages: ["PRIVATE_PAGE"],
          publishedDate: "2026-05-13",
        },
        {
          id: "e2",
          type: "observation",
          parent: "e1",
          title: "Capture",
          quote: "PRIVATE_QUOTE",
          locator: "Line 1",
          selector: { type: "TextQuoteSelector", exact: "PRIVATE_QUOTE" },
          at,
        },
        {
          id: "e3",
          type: "assertion",
          parent: "e2",
          links: ["e2"],
          title: "A flight left",
          at,
          frame: "event",
          roles: { location: "North Bay" },
          missing: [],
        },
      ],
    });
    store.save(state);
    const [prior] = store.histories("other");
    const { at: _at, ...indexedAssertion } = state.events[3];
    assert.doesNotMatch(JSON.stringify(prior), /PRIVATE_/);
    assert.equal(
      prior.events.find((e) => e.id === "e1")?.publishedDate,
      "2026-05-13",
    );
    assert.equal(prior.events.find((e) => e.id === "e2")?.parent, "e1");
    assert.deepEqual(
      prior.events.find((e) => e.id === "e3"),
      indexedAssertion,
    );
    assert.deepEqual(store.load("abc").events, state.events);
  } finally {
    store.close();
  }
});
function seedLegacyIndex(db: DatabaseSync) {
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
  t.onTestFinished(() => rm(dir, { recursive: true, force: true }));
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
  t.onTestFinished(() => persisted.close());
  assert.equal(
    persisted.prepare("SELECT data FROM investigations").get()?.data,
    data,
  );
});

test("a failed index rebuild rolls back and can be retried", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "case-index-"));
  t.onTestFinished(() => rm(dir, { recursive: true, force: true }));
  const db = new DatabaseSync(join(dir, "investigations.sqlite"));
  t.onTestFinished(() => db.close());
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
  t.onTestFinished(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "investigations.sqlite");
  const db = new DatabaseSync(path);
  t.onTestFinished(() => db.close());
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
    assert.deepEqual(
      row.graph,
      graph.filter(([, kind]) => kind !== "Verdict"),
    );
  } finally {
    reopened.close();
  }
});

test("an existing versioned index gains a searchable history", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "case-index-"));
  t.onTestFinished(() => rm(dir, { recursive: true, force: true }));
  const db = new DatabaseSync(join(dir, "investigations.sqlite"));
  seedLegacyIndex(db);
  db.exec(`
    ALTER TABLE case_index ADD COLUMN version INTEGER NOT NULL DEFAULT 0;
    UPDATE case_index SET version=1;
  `);
  db.close();

  const store = openStore(dir);
  t.onTestFinished(() => store.close());
  assert.equal(store.list()[0].status, "incomplete");
  assert.deepEqual(store.histories("other")[0].events, []);
});
