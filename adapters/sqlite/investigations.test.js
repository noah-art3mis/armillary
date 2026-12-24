import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { openStore } from "./investigations.js";

async function library(t) {
  const dir = await mkdtemp(join(tmpdir(), "armillary-index-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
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
    assert.deepEqual(card.graph.at(-1), [0, "Verdict", "Not Enough Evidence"]);
  } finally {
    store.close();
  }
  const upgraded = new DatabaseSync(path);
  try {
    assert.equal(
      upgraded.prepare("SELECT data FROM investigations").get().data,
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
    const state = {
      id: "abc",
      title: "Flights",
      events: [
        { id: "claim", type: "claim", title: "Flights" },
        {
          id: "e1",
          type: "source",
          parent: "claim",
          detail: "PRIVATE_TEXT",
          pages: ["PRIVATE_PAGE"],
          publishedDate: "2026-05-13",
        },
        { id: "e2", type: "observation", parent: "e1", quote: "PRIVATE_QUOTE" },
        {
          id: "e3",
          type: "assertion",
          parent: "e2",
          links: ["e2"],
          title: "A flight left",
          frame: "event",
          roles: { location: "North Bay" },
          missing: [],
        },
      ],
    };
    store.save(state);
    const [prior] = store.histories("other");
    assert.doesNotMatch(JSON.stringify(prior), /PRIVATE_/);
    assert.equal(
      prior.events.find((e) => e.id === "e1").publishedDate,
      "2026-05-13",
    );
    assert.equal(prior.events.find((e) => e.id === "e2").parent, "e1");
    assert.deepEqual(
      prior.events.find((e) => e.id === "e3"),
      state.events[3],
    );
    assert.deepEqual(store.load("abc").events, state.events);
  } finally {
    store.close();
  }
});
