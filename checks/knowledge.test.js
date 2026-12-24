import assert from "node:assert/strict";
import { test } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { archive, openArchive } from "../projections/archive.ts";
import { graphJSON } from "../projections/jsonld.ts";
import { recorded } from "../fixtures/airport.js";
import { openCases } from "../adapters/workspace.ts";
import { openStore } from "../adapters/sqlite/investigations.ts";
import { knowledge, priorMatches } from "../domain/knowledge.ts";

function caseFile() {
  const events = [
    { id: "claim", type: "claim", title: "How many departures?" },
  ];
  const state = {
    events,
    provider: "openrouter",
    status: "incomplete",
    title: events[0].title,
    id: "private-case",
    updatedAt: "2026-05-13T09:10:00.000Z",
    cost: 0,
  };
  const append = (entry) => {
    const id = "e" + events.length;
    events.push({ id, at: state.updatedAt, ...entry });
    return id;
  };
  events[0].at = state.updatedAt;
  const report = (title, roles = {}, missing = []) => {
    const source = append({
      type: "source",
      parent: "claim",
      title: "Daily ledger",
      detail: title,
    });
    const observation = append({
      type: "observation",
      parent: source,
      title: "Row",
      quote: title,
      selector: { type: "TextQuoteSelector", exact: title },
    });
    return append({
      type: "assertion",
      parent: observation,
      title,
      links: [observation],
      frame: "measurement",
      roles: {
        subject: "North Bay",
        measure: "cargo departures",
        period: "12 May",
        unit: "flights",
        value: "3",
        population: "cargo",
        coverage: "airport",
        ...roles,
      },
      missing,
    });
  };
  return { state, report, append };
}

test("knowledge keeps each source and scopes comparison suggestions by frame and qualifiers", () => {
  const { state, report } = caseFile();
  const text = "Three cargo flights departed.";
  const first = report(text);
  const repeat = report(text);
  const alternate = report("North Bay recorded three departures.");
  const conflict = report("Five cargo flights departed.", { value: "5" });
  const later = report(text, { period: "13 May" });
  const old = structuredClone(state);
  const { assertions, entities, matches } = knowledge(state);
  assert.deepEqual(state, old);
  assert.deepEqual(
    assertions.map((a) => a.sources),
    [["e1"], ["e4"], ["e7"], ["e10"], ["e13"]],
  );
  assert.deepEqual(
    entities.find((e) => e.role === "period" && e.label === "12 May")
      .assertions,
    [first, repeat, alternate, conflict],
  );
  for (const [right, kind] of [
    [repeat, "duplicate"],
    [alternate, "candidate"],
    [conflict, "conflict"],
  ]) {
    assert.ok(
      matches.find(
        (m) => m.left === first && m.right === right && m.kind === kind,
      ),
    );
  }
  assert.ok(matches.every((m) => m.left !== later && m.right !== later));
  state.events[1].status = "outdated";
  assert.equal(knowledge(state).assertions.length, 4);
  assert.ok(
    !knowledge(state).matches.some((m) => [m.left, m.right].includes(first)),
  );
  state.events[1].status = "complete";
  assert.deepEqual(knowledge(state), knowledge(old));
});

test("a shared label or different conditions do not establish a conflict", () => {
  const { state, report } = caseFile();
  report("The scheduled flights", { modality: "scheduled" });
  report("The actual flights", { modality: "actual", value: "4" });
  report("An incomplete entry", { value: "5" }, ["location"]);
  assert.ok(!knowledge(state).matches.some((m) => m.kind === "conflict"));
});

test("prior finds role values in the owner's saved investigations and forgets them after deletion", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "knowledge-"));
  const store = openStore(dir);
  const { state, report } = caseFile();
  const id = report("Three cargo flights departed.");
  state.events[1].publishedDate = "2026-05-13T00:00:00.000Z";
  store.save(state);
  store.save({ ...state, id: "demo", provider: "airport" });
  store.save({
    ...state,
    id: "inactive",
    events: state.events.map((e) =>
      e.id === id ? { ...e, status: "outdated" } : e,
    ),
  });
  store.close();
  const answers = [];
  let caseId;
  const app = openCases({
    dir,
    providers: {
      connect: async () =>
        recorded((messages) => {
          const last = messages.at(-1);
          if (last.role === "toolResult") {
            answers.push(JSON.parse(last.content[0].text).cases);
            return ["Done."];
          }
          return [
            [
              "prior",
              {
                parent: "claim",
                purpose: "Check earlier records",
                query: "north bay",
                caseId,
              },
            ],
          ];
        }),
    },
  });
  t.onTestFinished(async () => {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  });
  async function run(endPublishedDate) {
    const { id } = await app.create({
      provider: "openrouter",
      text: "Verify the ledger.",
      endPublishedDate,
    });
    await app.idle(id);
    return answers.at(-1);
  }
  const cases = await run();
  assert.deepEqual(
    cases.map((c) => c.id),
    [state.id],
  );
  assert.deepEqual(cases[0].assertionIds, [id]);
  assert.ok(!cases[0].graph && !cases[0].events);
  const cutoff = state.events[1].publishedDate;
  assert.deepEqual(await run(cutoff), []);
  caseId = state.id;
  const [filtered] = await run(cutoff);
  assert.deepEqual(filtered.events, []);
  const [detail] = await run();
  assert.deepEqual(
    detail.events.find((e) => e.id === id).roles,
    state.events.at(-1).roles,
  );
  assert.deepEqual(detail.events.find((e) => e.id === id).links, ["e2"]);
  caseId = undefined;
  await app.remove(state.id);
  assert.deepEqual(await run(), []);
});

test("an archive preserves sourced roles and resolution edges, rejects forged selections and still reads quoted histories", () => {
  const { state, report, append } = caseFile();
  const id = report("On 12 May the ledger listed 3 cargo departures.", {}, [
    "coverage",
  ]);
  delete state.events.at(-1).roles.coverage;
  const gap = append({
    type: "gap",
    parent: id,
    title: "Where did the flights depart?",
    role: "coverage",
    material: true,
    links: [id],
  });
  const other = report("3 flights departed from North Bay on 12 May.", {
    coverage: "North Bay",
  });
  const answer = append({
    type: "finding",
    parent: "claim",
    title: "North Bay is the listed departure airport.",
    links: [other],
    relation: "context",
    role: "coverage",
    resolves: [gap],
    checks: [
      {
        target: id,
        role: "coverage",
        status: "contextualized",
        value: "North Bay",
        reason: "The station is named in the log.",
      },
    ],
  });
  const file = archive(state);
  const copy = openArchive(file);
  assert.deepEqual(copy.events, state.events);
  assert.equal(graphJSON(state), graphJSON(copy));
  const graph = JSON.parse(graphJSON(copy))["@graph"];
  const byId = (id) => graph.find((n) => n["schema:identifier"] === id);
  assert.deepEqual(byId(answer)["arm:resolves"], [{ "@id": byId(gap)["@id"] }]);
  assert.deepEqual(byId(answer)["arm:checks"][0]["arm:target"], {
    "@id": byId(id)["@id"],
  });
  assert.equal(byId(answer)["arm:checks"][0]["arm:state"], "contextualized");
  assert.equal(byId(gap)["arm:missingRole"], "coverage");
  assert.equal(byId(gap)["arm:material"], true);
  assert.equal(byId(id)["arm:frame"], "measurement");
  assert.deepEqual(byId(id)["arm:missingRole"], ["coverage"]);
  assert.deepEqual(byId(id)["prov:wasDerivedFrom"], [
    { "@id": byId("e2")["@id"] },
  ]);
  assert.equal(byId("e2")["prov:wasQuotedFrom"]["@id"], byId("e1")["@id"]);
  assert.equal(byId("e2")["oa:hasSelector"]["oa:exact"], state.events[2].quote);
  assert.equal(byId(id)["arm:measure"], "cargo departures");
  assert.ok(
    graph.find(
      (n) => n["arm:role"] === "period" && n["schema:name"] === "12 May",
    ),
  );
  assert.ok(!JSON.stringify(graph).includes(state.id));
  for (const mutate of [
    (events) => (events[2].selector.exact = "other text"),
    (events) => (events[3].links = ["e1"]),
    (events) => (events[3].roles["@type"] = "injected"),
    (events) => (events[3].missing = ["measure"]),
    (events) => (events[3].roles.value = "7"),
    (events) => (events.at(-1).checks[0].target = "e999"),
    (events) => (events.at(-1).resolves = [id]),
    (events) => (events.at(-1).resolves = ["e999"]),
    (events) => (events.at(-1).links = ["e2"]),
  ]) {
    const edited = JSON.parse(file);
    mutate(edited.events);
    assert.throws(() => openArchive(JSON.stringify(edited)));
  }
  const revised = JSON.parse(file);
  revised.events[1].status = "stopped";
  assert.equal(
    openArchive(JSON.stringify(revised)).events.at(-1).status,
    "outdated",
  );
  state.events.splice(3);
  delete state.events[2].selector;
  state.events[2].type = "passage";
  append({
    type: "finding",
    parent: "claim",
    title: "Three departures.",
    links: ["e2"],
    relation: "context",
  });
  assert.equal(openArchive(archive(state)).events[2].type, "passage");
});

test("a visual observation needs a region in the selected source and exports uncertainty", () => {
  const { state, report } = caseFile();
  report("3 departures on 12 May");
  const [, source, observation] = state.events;
  source.mime = "image/png";
  const region = {
    location: "middle",
    text: "3",
    description: "A sign reading " + observation.quote,
    uncertainty: "Blurred",
  };
  source.regions = [region];
  Object.assign(observation, {
    selector: { type: "FragmentSelector", value: region.location },
    region: 0,
    uncertainty: region.uncertainty,
  });
  const copy = openArchive(archive(state));
  assert.deepEqual(copy.events[2], observation);
  const graph = JSON.parse(graphJSON(copy))["@graph"];
  const selection = graph.find((n) => n["arm:action"] === "observation");
  assert.equal(selection["arm:uncertainty"], region.uncertainty);
  assert.equal(selection["arm:region"], 0);
  assert.ok(!selection["prov:wasQuotedFrom"]);
  for (const edit of [
    { region: 1 },
    {
      selector: { type: "TextQuoteSelector", exact: observation.quote },
      region: undefined,
    },
    { selector: { type: "FragmentSelector", value: "left" } },
    { quote: "invented" },
    { uncertainty: "certain" },
  ]) {
    const exported = JSON.parse(archive(state));
    Object.assign(exported.events[2], edit);
    assert.throws(() => openArchive(JSON.stringify(exported)));
  }
});

test("only a matching anchor can produce a comparison, and alternate polarity spellings are not contradictory", () => {
  const { state, report } = caseFile();
  report("Plane maintenance.");
  report("Cargo delayed.");
  for (const e of state.events.filter((e) => e.type === "assertion")) {
    e.frame = "event";
    e.roles = { subject: "North Bay" };
    e.missing = ["predicate", "participants", "time", "location", "outcome"];
  }
  assert.deepEqual(knowledge(state).matches, []);
  report("Three flights", { polarity: "positive" });
  report("Flights took off", { polarity: "affirmative" });
  assert.equal(knowledge(state).matches[0].kind, "candidate");
});

test("a deliberate query can surface differently worded prior assertions about the same comparison", () => {
  const { state, report } = caseFile();
  const current = report("New ledger figures");
  const earlier = caseFile();
  earlier.report("Revised dispatch report", { period: "13 May" });
  const previous = earlier.report("Initial dispatch report", { value: "5" });
  const find = priorMatches(state.events, "new ledger");
  assert.deepEqual(find(earlier.state.events), {
    assertionIds: [previous],
    comparisons: [{ current, previous, kind: "conflict" }],
  });
  assert.deepEqual(
    priorMatches(state.events, "unrelated")(earlier.state.events),
    { assertionIds: [], comparisons: [] },
  );
});

test("prior keeps repetitions and conflicting values in the same scope in either order", () => {
  const three = "Three cargo flights departed.";
  const earlier = caseFile();
  const previous = earlier.report(three);
  for (const values of [
    ["3", "5"],
    ["5", "3"],
    ["3", "5", "5.0", "3"],
  ]) {
    const { state, report } = caseFile();
    const entries = values.map((value) =>
      report(value === "3" ? three : "Five flights departed.", { value }),
    );
    const result = priorMatches(state.events, "north bay")(earlier.state.events);
    assert.deepEqual(result.assertionIds, [previous]);
    assert.deepEqual(
      result.comparisons.sort((a, b) => a.kind.localeCompare(b.kind)),
      [
        { current: entries[values.indexOf("5")], previous, kind: "conflict" },
        { current: entries[values.indexOf("3")], previous, kind: "duplicate" },
      ],
    );
  }
});

test("scoped comparison questions survive export and cannot be silently bypassed", () => {
  const { state, append, report } = caseFile();
  const question = append({
    type: "question",
    parent: "claim",
    title: "Compare the two totals.",
    scopes: [
      {
        title: "How many departures?",
        frame: "comparison",
        roles: { measure: "departures" },
        missing: ["change", "unit", "baseline", "comparisonPeriod", "coverage"],
      },
    ],
  });
  const a = report("3 cargo departures on 12 May.");
  const finding = append({
    type: "finding",
    parent: question,
    title: "Departures recorded",
    links: [a],
    relation: "context",
  });
  const exported = archive(state);
  const graph = JSON.parse(graphJSON(state))["@graph"];
  const proposed = graph.find((e) => e["arm:action"] === "question")[
    "arm:proposedAssertion"
  ];
  assert.deepEqual(
    proposed[0]["arm:missingRole"],
    state.events[1].scopes[0].missing,
  );
  const forged = JSON.parse(exported);
  forged.events[1].scopes[0].title = "90% of flights were diverted.";
  assert.throws(() => openArchive(JSON.stringify(forged)));
  append({
    type: "report",
    parent: "claim",
    title: "Supported",
    classification: "Supported",
    links: [finding],
  });
  assert.throws(() => archive(state), /comparison/i);
});
test("archive import cannot replace a missing comparison period with a value absent from the submission", () => {
  const { state, append } = caseFile();
  append({
    type: "question",
    title: "Check the change",
    parent: "claim",
    scopes: [
      {
        title: "How many departures?",
        frame: "comparison",
        roles: { comparisonPeriod: "not specified" },
        missing: ["measure", "change", "unit", "baseline", "coverage"],
      },
    ],
  });
  assert.throws(() => archive(state), /scope/i);
});

test("a definitive archived verdict needs an active finding", () => {
  const { state, append } = caseFile();
  const gap = append({
    type: "gap",
    parent: "claim",
    title: "Operator unknown",
    material: false,
  });
  append({
    type: "report",
    parent: "claim",
    title: "Supported",
    classification: "Supported",
    links: [gap],
  });
  state.status = "done";
  assert.throws(() => openArchive(archive(state)), /finding/);
});
test("archives and JSON-LD retain the scope addressed by each check", () => {
  const { state, append, report } = caseFile();
  const scope = {
    title: "Departures",
    frame: "comparison",
    roles: { measure: "departures" },
    missing: ["change", "unit", "baseline", "comparisonPeriod", "coverage"],
  };
  const target = append({
    type: "question",
    parent: "claim",
    title: "Compare",
    scopes: [scope, { ...scope, title: "Other departures" }],
  });
  const a = report("3 cargo departures on 12 May.");
  const checks = [0, 1].flatMap((scopeIndex) =>
    scope.missing.map((role) => ({
      target,
      scope: scopeIndex,
      role,
      status: "immaterial",
      reason: "The full series covers all periods.",
    })),
  );
  const f = append({
    type: "finding",
    title: "Series",
    parent: target,
    links: [a],
    relation: "supports",
    checks,
  });
  append({
    type: "report",
    title: "Supported",
    parent: "claim",
    classification: "Supported",
    links: [f],
  });
  const saved = openArchive(archive(state));
  assert.deepEqual(saved.events.find((e) => e.id === f).checks, checks);
  saved.events.find((e) => e.id === f).checks[0].scope = 2;
  assert.throws(() => openArchive(JSON.stringify(saved)), /scope/i);
  const row = JSON.parse(graphJSON(state))["@graph"].find(
    (e) => e["arm:checks"],
  );
  assert.equal(row["arm:checks"].at(-1)["arm:scopeIndex"], 1);
});
test("knowledge includes evidence gathered from a gap raised against a superseded report", () => {
  const { state, append, report } = caseFile();
  const previous = append({
    type: "report",
    parent: "claim",
    status: "outdated",
  });
  const gap = append({ type: "gap", parent: previous, material: true });
  const assertion = report("3 departures");
  const source = state.events.find((e) => e.type === "source");
  source.parent = gap;
  assert.deepEqual(
    knowledge(state).assertions.map((a) => [a.id, a.sources]),
    [[assertion, [source.id]]],
  );
});

test("a nonnumeric measurement cannot hide a same-case conflict", () => {
  for (const values of [
    ["several", "3", "5", "3"],
    ["3", "5", "3", "several"],
  ]) {
    const { state, report } = caseFile();
    const ids = values.map((value) => report(value + " flights", { value }));
    const three = ids[values.indexOf("3")];
    const five = ids[values.indexOf("5")];
    const repeated = ids[values.lastIndexOf("3")];
    const { matches } = knowledge(state);
    assert.deepEqual(matches.filter((m) => m.kind === "conflict"), [
      { left: three, right: five, kind: "conflict" },
    ]);
    assert.deepEqual(matches.filter((m) => m.kind === "duplicate"), [
      { left: three, right: repeated, kind: "duplicate" },
    ]);
  }
});
