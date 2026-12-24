import { test } from "vitest";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openCases } from "../adapters/workspace.ts";
import { archive, openArchive } from "../projections/archive.ts";
import { graphJSON } from "../projections/jsonld.ts";

async function airport(t: import("vitest").TestContext) {
  const dir = await mkdtemp(join(tmpdir(), "portable-"));
  const app = openCases({ dir });
  t.onTestFinished(async () => {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  });
  return app.idle((await app.create({ provider: "airport" })).id);
}

test("airport report classification survives export", async (t) => {
  const state = await airport(t);
  const copy = openArchive(archive(state));
  assert.equal(copy.tokens, state.tokens);
  assert.equal(copy.modelCost, state.modelCost);
  assert.equal(
    openArchive(archive(state)).events.at(-1)?.classification,
    "Refuted",
  );
});
test("reopening rejected actions keeps original numbering without presenting them as evidence", async (t) => {
  const state = await airport(t);
  const last = state.events.at(-1);
  assert.ok(last?.type === "report");
  Object.assign(last, {
    type: "gap",
    actor: "reader",
    title: "Unable to complete record",
    detail: "Invalid premise",
    links: undefined,
  });
  const reopened = openArchive(archive(state));
  assert.equal(reopened.status, "incomplete");
  assert.equal(reopened.events.at(-1)?.id, last.id);
  assert.equal(reopened.events.at(-1)?.type, "execution");
  assert.doesNotMatch(graphJSON(reopened), /Unable to complete record/);
  state.events.push({
    ...last,
    id: "e12",
    type: "report",
    actor: "investigator",
    links: [last.id],
    title: "Unsupported",
  });
  const again = openArchive(archive(openArchive(archive(state))));
  assert.equal(again.status, "incomplete");
  assert.doesNotMatch(graphJSON(again), /Unsupported/);
  state.events.push({
    id: "e13",
    type: "message",
    actor: "user",
    title: "Why?",
    at: last.at,
    parent: last.id,
  });
  state.events.push({
    id: "e14",
    type: "instruction",
    title: "Review the record",
    actor: "user",
    parent: "e13",
    at: last.at,
  });
  const graph = JSON.parse(graphJSON(state))["@graph"];
  const find = (id: string) =>
    graph.find((n: Record<string, unknown>) => n["schema:identifier"] === id);
  assert.equal(find("e13"), undefined);
  assert.equal(find("e14")["prov:used"]["@id"], find(last.parent)["@id"]);
});
test("a stopped premise invalidates the dependent verdict when reopened", async (t) => {
  const state = await airport(t);
  const report = state.events.at(-1);
  assert.ok(report?.type === "report");
  state.events.find((e) => e.id === report.links[0])!.status = "stopped";
  const restored = openArchive(archive(state));
  assert.equal(restored.status, "incomplete");
  assert.equal(restored.events.at(-1)?.status, "outdated");
});
test("message references survive export and cannot point to a different event", async (t) => {
  const state = await airport(t);
  const references = [
    { label: "#01", id: "claim" },
    { label: "#02", id: state.events[1].id },
  ];
  state.events.push({
    id: "e999",
    type: "message",
    actor: "user",
    title: "Compare #01 and #02",
    parent: "claim",
    at: state.updatedAt!,
    references,
  });
  assert.deepEqual(
    openArchive(archive(state)).events.at(-1)?.references,
    references,
  );
  for (const intent of ["correction", "instruction"]) {
    Object.assign(state.events.at(-1)!, { type: intent, intent });
    assert.deepEqual(
      openArchive(archive(state)).events.at(-1)?.references,
      references,
    );
    assert.doesNotThrow(() => graphJSON(state));
  }
  references[1].id = "e999";
  assert.throws(() => archive(state), /reference/i);
});

test("airport snapshots travel without local authority or attachment routes", async (t) => {
  const state = await airport(t);
  const payload = {
    ...state,
    status: "running" as const,
    start: "dispatch",
    documents: { secret: "private" },
  };
  const file = archive(payload);
  assert.doesNotMatch(
    file,
    /dispatch|private|\/api\/cases|original"|\bcredentials\b/,
  );
  const restored = openArchive(file);
  assert.equal(restored.readOnly, true);
  assert.equal(restored.status, "paused");
  assert.deepEqual(
    restored.events.map((e) => e.id),
    state.events.map((e) => e.id),
  );
  assert.equal(archive(restored), file);
});

test("untrusted files cannot restore case authority, invalid dependencies or unsafe URLs", async (t) => {
  const file = archive(await airport(t));
  type Payload = { events: Record<string, unknown>[] };
  for (const mutate of [
    (x) => x.events.push(x.events[1]),
    (x) => (x.events[1].parent = x.events[1].id),
    (x) => (x.events[1].id = "constructor"),
    (x) => (x.events[0].type = "question"),
    (x) => (x.events.find((e) => e.type === "finding")!.links = ["claim"]),
    (x) =>
      (x.events.find((e) => e.type === "observation")!.pageText = "Forged"),
    (x) => (x.events.find((e) => e.type === "observation")!.quote = "invented"),
    (x) => (x.events[1].title = { html: "<a>" }),
  ] satisfies Array<(x: Payload) => unknown>) {
    const x: Payload = JSON.parse(file);
    mutate(x);
    assert.throws(() => openArchive(JSON.stringify(x)));
  }
  const x = JSON.parse(file);
  Object.assign(x, {
    start: "dispatch",
    readOnly: false,
    status: "running",
    id: "../local",
  });
  Object.assign(x.events[1], {
    original: "/api/cases/example",
    url: "javascript:alert(1)",
    cases: ["private"],
  });
  x.events[2].results = [
    { url: "https://user:pw@example.org", title: "Example" },
  ];
  const restored = openArchive(JSON.stringify(x));
  assert.equal(restored.readOnly, true);
  assert.doesNotMatch(
    JSON.stringify(restored),
    /dispatch|\.\.\/local|\/api\/cases|javascript:|private|user:pw/,
  );
});

test("JSON-LD maps checked quotations, assessments and reports separately from searches", async (t) => {
  const state = await airport(t);
  const data = JSON.parse(graphJSON(state));
  const node = (type: string) =>
    data["@graph"].find(
      (n: Record<string, unknown>) => n["arm:action"] === type,
    );
  assert.equal(
    node("observation")["prov:wasQuotedFrom"]["@id"],
    data["@graph"].find(
      (n: Record<string, unknown>) =>
        n["schema:identifier"] ===
        state.events.find((e) => e.type === "observation")!.parent,
    )["@id"],
  );
  assert.deepEqual(node("assertion")["prov:wasDerivedFrom"], [
    { "@id": node("observation")["@id"] },
  ]);
  assert.deepEqual(node("finding")["prov:wasDerivedFrom"], [
    { "@id": node("assertion")["@id"] },
  ]);
  assert.deepEqual(node("report")["prov:wasDerivedFrom"], [
    { "@id": node("finding")["@id"] },
  ]);
  assert.equal(node("report")["arm:classification"], "Refuted");
  assert.equal(node("search")["@type"], "prov:Activity");
  assert.ok(!JSON.stringify(data).includes("/api/cases/"));
});

test("an archive preserves reused document counts without exposing case IDs", async (t) => {
  const { reportText } = await import("./report-text.ts");
  const state = await airport(t);
  for (const e of state.events.filter((e) => e.type === "source")) {
    e.fromCase = "private-case-id";
    delete e.url;
  }
  const file = archive(state);
  assert.doesNotMatch(file, /private-case-id/);
  const copy = reportText(openArchive(file));
  assert.match(copy, /Earlier cases consulted 1/);
  assert.doesNotMatch(copy, /Uploads/);
});
test("an exported case keeps safe dated failure history separate from its evidence", async (t) => {
  const state = await airport(t);
  const failure = {
    incidentId: crypto.randomUUID(),
    code: "internal",
    stage: "runtime",
    recovery: "retry",
    at: state.updatedAt!,
  };
  const privateFailure = { ...failure, cause: "PRIVATE_MARKER" };
  const payload = { ...state, failures: [privateFailure] };
  const copy = openArchive(archive(payload));
  assert.deepEqual(copy.failures, [failure]);
  assert.deepEqual(copy.events, openArchive(archive(state)).events);
});
