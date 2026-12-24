import { test } from "vitest";
import assert from "node:assert/strict";
import { thread, sourceLink } from "../projections/graph.ts";
import { replayStops, mapEvents } from "./events.js";

test("source cards use a decoded filename and host when the saved title is a URL", () => {
  function card(url, title = url) {
    const source = Object.freeze({ id: "notice", type: "source", title, url });
    return mapEvents([source], new Set()).notice.summary;
  }
  const url =
    "https://files.example.org/archives/Notice%2C%20May.pdf?download=true#page=1";
  assert.equal(card(url), "Notice, May.pdf · files.example.org");
  assert.equal(card(url, "Airport schedule"), "Airport schedule");
  assert.equal(card("https://example.org/"), "example.org");
  assert.equal(card("https://example.org/%FF"), "example.org");
});
test("replay folds extracted links into their source without renumbering subsequent events", () => {
  const link = { type: "lead", actor: "reader" };
  assert.deepEqual(
    replayStops([
      { type: "claim" },
      { type: "source" },
      link,
      link,
      { type: "lead", actor: "investigator" },
      { type: "finding" },
    ]),
    [1, 4, 5, 6],
  );
});
const history = [
  { id: "claim", type: "claim", title: "All flights stopped" },
  {
    id: "cargo",
    type: "question",
    title: "Did cargo flights depart?",
    parent: "claim",
  },
  {
    id: "lookup",
    type: "search",
    title: "Look up departures",
    parent: "cargo",
  },
  { id: "log", type: "source", title: "Flight log", parent: "lookup" },
  { id: "more", type: "lead", title: "Check the archives", parent: "log" },
  {
    id: "passenger",
    type: "question",
    title: "What about passengers?",
    parent: "claim",
  },
  { id: "extra", type: "lead", title: "Check for delays", parent: "passenger" },
];
test("collapse keeps sources and unresolved questions visible and expands only the selected branch", () => {
  const cards = mapEvents(history, new Set());
  assert.deepEqual(Object.keys(cards), [
    "claim",
    "cargo",
    "log",
    "more",
    "passenger",
    "extra",
  ]);
  assert.equal(cards.log.parent, "cargo");
  assert.equal(cards.cargo.summary, "Did cargo flights depart?");
  assert.equal(thread(history, "more"), "cargo");
  const expanded = mapEvents(history, new Set(["cargo"]));
  assert.equal(expanded.log.parent, "lookup");
  assert.equal(expanded.more.summary, "Check the archives");
  assert.equal(expanded.extra.parent, "passenger");
});
test("expanding a source keeps extracted links off the map until selected or followed", () => {
  const links = ["a", "b", "c"].map((id) => ({
    id,
    parent: "log",
    type: "lead",
    actor: "reader",
    status: "open",
  }));
  const events = [
    ...history,
    ...links,
    { type: "note", id: "read", parent: "c" },
  ];
  const open = new Set(["cargo"]);
  const result = mapEvents(events, open, "a");
  assert.equal(result.a.parent, "log");
  assert.equal(result.b, undefined);
  assert.equal(result.read.parent, "c");
  assert.equal(mapEvents(events, open).a, undefined);
  assert.equal(result.more.parent, "log");
});
test("only web addresses and local saved originals can be opened", () => {
  assert.equal(sourceLink("javascript:alert(1)"), null);
  assert.equal(sourceLink("//external.example"), null);
  assert.equal(
    sourceLink("https://example.org/log"),
    "https://example.org/log",
  );
  assert.equal(sourceLink("/api/files/log", true), "/api/files/log");
  assert.equal(sourceLink("//evil.org/", true), null);
  assert.equal(sourceLink("/\\evil.org/", true), null);
});
import { impact, connections } from "./events.js";
const investigation = [
  ...history,
  { id: "check", type: "passage", parent: "log", title: "The flight left" },
  {
    id: "proof",
    type: "finding",
    parent: "cargo",
    links: ["check"],
    relation: "contradicts",
    title: "Cargo departed",
  },
  {
    id: "final",
    type: "report",
    parent: "claim",
    links: ["proof"],
    title: "Open for cargo",
  },
  { id: "revise", type: "correction", parent: "log", title: "Wrong log" },
  {
    id: "later",
    type: "finding",
    parent: "cargo",
    links: ["check"],
    title: "Later reading",
  },
];
test("simplified nodes group investigator leads and omit extracted links", () => {
  const cards = mapEvents(
    [
      ...history,
      {
        type: "lead",
        actor: "reader",
        id: "menu",
        parent: "log",
        status: "open",
      },
    ],
    new Set(),
  );
  assert.deepEqual(
    Object.keys(cards).filter((id) => cards[id].group === "Leads"),
    ["more", "extra"],
  );
  assert.equal(cards.menu, undefined);
  assert.equal(cards.more.parent, "log");
});
test("correction impact follows premises into earlier conclusions only", () => {
  assert.deepEqual(impact(investigation, "revise"), ["proof", "final"]);
  assert.equal(mapEvents(investigation, new Set()).proof.parent, "check");
  assert.equal(mapEvents(investigation, new Set()).proof.stance, "contradicts");
  assert.ok(
    connections(investigation, "proof").some(
      (r) => r.id === "check" && r.label === "Evidence",
    ),
  );
});
test("provenance distinguishes an actual linked reference from a search route", () => {
  const log = {
    id: "e1",
    type: "source",
    parent: "claim",
    title: "News report",
  };
  const link = {
    id: "e2",
    type: "lead",
    actor: "reader",
    parent: "e1",
    title: "Flight log",
    url: "https://example.org",
  };
  const path = [
    history[0],
    log,
    link,
    { id: "e3", type: "note", parent: "e2", url: link.url },
    { id: "e4", type: "source", parent: "e3", url: link.url },
  ];
  assert.ok(!connections(path, "e1").some((r) => r.id === link.id));
  assert.ok(
    connections(path, "e1").some((r) => r.id === "e4" && r.label === "Cites"),
  );
  assert.ok(
    connections(path, "e4").some(
      (r) => r.id === "e1" && r.label === "Cited by",
    ),
  );
  assert.ok(
    connections(history, "log").some(
      (r) => r.id === "lookup" && r.label === "Found via",
    ),
  );
  assert.ok(!connections(history, "log").some((r) => r.label === "Cited by"));
});
test("a read directly under its citing document resolves only an extracted URL", () => {
  const path = [
    history[0],
    { id: "article", type: "source", parent: "claim" },
    {
      id: "link",
      type: "lead",
      actor: "reader",
      parent: "article",
      url: "https://example.org/log",
    },
    {
      id: "request",
      type: "note",
      parent: "article",
      url: "https://example.org/log",
    },
    {
      id: "log",
      type: "source",
      url: "https://example.org/log",
      parent: "request",
    },
  ];
  assert.ok(
    connections(path, "article").some(
      (r) => r.id === "log" && r.label === "Cites",
    ),
  );
  assert.ok(
    !connections(
      path.filter((e) => e.id !== "link"),
      "article",
    ).some((r) => r.label === "Cites"),
  );
});
test("log and graph item numbers do not change on expansion", () => {
  const folded = mapEvents(history, new Set()),
    expanded = mapEvents(history, new Set(["cargo"]));
  assert.equal(folded.log.code, "04");
  assert.equal(folded.log.code, expanded.log.code);
  assert.equal(expanded.lookup.code, "03");
});
import { references } from "./events.js";
test("numbered references resolve independently of graph selection and ignore URL fragments", () => {
  assert.deepEqual(
    references(history, "Compare #04 with #02 and #04. https://example.org/#1"),
    ["log", "cargo"],
  );
  assert.throws(() => references(history, "#00 was wrong"), /Unknown/);
  assert.throws(() => references(history, "Check #50"), /Unknown/);
});
test("findings distinguish support, contradiction and non-decisive evidence", () => {
  const glyph = (relation) =>
    mapEvents([{ id: "f", type: "finding", relation }], new Set()).f.icon();
  assert.match(glyph("contradicts"), /M8 8l8 8M16 8l-8 8/);
  assert.match(glyph("supports"), /M8 12l3 3 6-7/);
  for (const relation of ["context", "insufficient", undefined]) {
    assert.notEqual(glyph(relation), glyph("supports"));
    assert.notEqual(glyph(relation), glyph("contradicts"));
  }
});
test("every investigation node has an identifiable icon", () => {
  const types =
    "claim question instruction message source search finding correction report stop lead gap passage note".split(
      " ",
    );
  const icons = types.map((type) =>
    mapEvents([{ id: "one", type, title: type }], new Set()).one.icon(),
  );
  assert.ok(icons.every((icon) => icon?.includes("<svg")));
  assert.equal(new Set(icons).size, types.length);
});

test("a verdict belongs to the claim while its evidence follows only its cited premises", () => {
  const report = {
    ...investigation.find((e) => e.id === "final"),
    parent: "cargo",
    links: ["proof", "missing"],
  };
  const events = [
    ...investigation.filter((e) => e.id !== "final"),
    { id: "missing", type: "gap", parent: "cargo", title: "Unknown period" },
    report,
  ];
  const cards = mapEvents(events, new Set());
  assert.equal(cards.final.parent, events[0].id);
  assert.equal(cards.final.label, "Verdict");
  assert.equal(cards.cargo.label, "Question");
  assert.equal(cards.claim.label, "Claim");
  assert.deepEqual(
    connections(events, "final")
      .filter((e) => e.label === "Evidence")
      .map((e) => e.id),
    report.links,
  );
});

test("shared evidence edges combine all active finding relations in either order", () => {
  const relations = ["supports", "contradicts", "context", "insufficient"];
  const expected = [
    undefined,
    "supports",
    "contradicts",
    "Conflicting",
    "contextualizes",
    "supports",
    "contradicts",
    "Conflicting",
    "insufficient",
    "supports",
    "contradicts",
    "Conflicting",
    "contextualizes",
    "supports",
    "contradicts",
    "Conflicting",
  ];
  for (const [mask, stance] of expected.entries()) {
    const findings = relations
      .filter((_, i) => mask & (1 << i))
      .map((relation) => ({
        type: "finding",
        id: relation,
        relation,
        parent: "q",
        links: ["p", "other"],
      }));
    for (const order of [findings, [...findings].reverse()]) {
      const events = [
        { id: "claim", type: "claim" },
        { id: "q", type: "question", parent: "claim" },
        { id: "s", type: "search", parent: "q" },
        { id: "doc", type: "source", parent: "s" },
        { id: "p", type: "passage", parent: "doc" },
        { id: "other", type: "passage", parent: "claim" },
        ...order,
        {
          id: "old",
          type: "finding",
          status: "outdated",
          parent: "q",
          links: ["p"],
          relation: "supports",
        },
        {
          id: "stopped",
          type: "finding",
          status: "stopped",
          parent: "q",
          links: ["p"],
          relation: "contradicts",
        },
      ];
      const cards = mapEvents(events, new Set(["q"]));
      for (const key of ["q", "s", "doc", "p", "other"])
        assert.equal(cards[key].edgeStance, stance, key + " mask " + mask);
      assert.equal(cards.doc.stance, undefined);
      assert.equal(cards.claim.edgeStance, undefined);
    }
  }
});

test("an assertion rests on its source when the observation is folded", () => {
  const items = [
    { id: "claim", type: "claim" },
    { id: "s", type: "source", parent: "claim" },
    { id: "o", type: "observation", parent: "s" },
    { id: "a", type: "assertion", parent: "o", links: ["o"] },
    {
      id: "f",
      type: "finding",
      parent: "claim",
      links: ["a"],
      relation: "supports",
    },
  ];
  const folded = mapEvents(items, new Set());
  assert.equal(folded.a.parent, "s");
  assert.equal(folded.o, undefined);
  assert.equal(folded.s.edgeStance, "supports");
  assert.equal(mapEvents(items, new Set(), "o").a.parent, "o");
  assert.equal(mapEvents(items, new Set(["claim"])).a.parent, "o");
  assert.equal(mapEvents(items.slice(0, 3), new Set()).o.parent, "s");
});

test("correction impact and connections include scope checks and resolved gaps", () => {
  const events = [
    { id: "claim", type: "claim" },
    { id: "q", type: "question", parent: "claim" },
    { id: "gap", type: "gap", parent: "claim" },
    {
      id: "f",
      type: "finding",
      parent: "claim",
      checks: [{ target: "q" }],
      resolves: ["gap"],
    },
    { id: "r", type: "report", parent: "claim", links: ["f"] },
  ];
  for (const parent of ["q", "gap"]) {
    const history = [...events, { id: "c", type: "correction", parent }];
    assert.deepEqual(impact(history, "c"), ["f", "r"]);
    assert.ok(connections(events, "f").some((r) => r.id === parent));
    assert.ok(connections(events, parent).some((r) => r.id === "f"));
  }
});

test("progress notes do not become claim branches or connections when expanded", () => {
  const events = [
    { id: "root", type: "claim", title: "Closed?" },
    {
      id: "note",
      type: "note",
      actor: "investigator",
      title: "Investigator",
      detail: "Checking records.",
      parent: "root",
    },
    {
      id: "read",
      type: "note",
      actor: "reader",
      title: "Read bulletin",
      parent: "root",
    },
  ];
  const cards = mapEvents(events, new Set(["root"]), "note");
  assert.ok(!cards.note);
  assert.equal(cards.read.code, "03");
  assert.deepEqual(connections(events, "root"), [
    { id: "read", label: "Led to" },
  ]);
  assert.deepEqual(connections(events, "note"), []);
});
test("a titled investigator note interprets linked evidence under its own parent", () => {
  const question = { type: "question", id: "q", title: "When?" };
  const note = {
    type: "note",
    actor: "investigator",
    id: "n",
    title: "The narrower reading",
    links: ["s"],
    parent: "q",
  };
  const cards = mapEvents(
    [
      question,
      { type: "source", id: "s", parent: "q", title: "Schedule" },
      note,
    ],
    new Set(["q"]),
  );
  assert.equal(cards.n.groupName, "Note");
  assert.equal(cards.n.label, "Note · Analysis");
  assert.equal(cards.n.parent, "q");
});

test("finding labels distinguish the relation from the graph edge", () => {
  for (const relation of [
    "context",
    "supports",
    "contradicts",
    "insufficient",
  ]) {
    const card = mapEvents(
      [{ id: "f", type: "finding", relation }],
      new Set(),
    ).f;
    assert.equal(card.groupName, "Finding");
    assert.equal(card.kindName, "Finding");
    assert.equal(
      card.assessment,
      relation[0].toUpperCase() + relation.slice(1),
    );
    assert.equal(
      card.stance,
      relation === "context" ? "contextualizes" : relation,
    );
  }
});
