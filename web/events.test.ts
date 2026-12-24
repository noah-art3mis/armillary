import type { InvestigationEvent as Event } from "../domain/events.ts";
import { sample } from "./test-data.ts";
import { test } from "vitest";
import assert from "node:assert/strict";
import { thread, sourceLink } from "../projections/graph.ts";
import { replayStops, mapEvents } from "./events.ts";

test("source cards use a decoded filename and host when the saved title is a URL", () => {
  function card(url: string, title = url) {
    const source = Object.freeze({
      ...sample.source,
      id: "notice",
      title,
      url,
    });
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
  const link = { ...sample.lead, actor: "reader" };
  assert.deepEqual(
    replayStops([
      { ...sample.claim },
      { ...sample.source },
      link,
      link,
      { ...sample.lead, actor: "investigator" },
      { ...sample.finding },
    ]),
    [1, 4, 5, 6],
  );
});
const history = [
  { ...sample.claim, id: "claim", title: "All flights stopped" },
  {
    ...sample.question,
    id: "cargo",

    title: "Did cargo flights depart?",
    parent: "claim",
  },
  {
    ...sample.search,
    id: "lookup",

    title: "Look up departures",
    parent: "cargo",
  },
  { ...sample.source, id: "log", title: "Flight log", parent: "lookup" },
  { ...sample.lead, id: "more", title: "Check the archives", parent: "log" },
  {
    ...sample.question,
    id: "passenger",

    title: "What about passengers?",
    parent: "claim",
  },
  {
    ...sample.lead,
    id: "extra",
    title: "Check for delays",
    parent: "passenger",
  },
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
    ...sample.lead,
    id,
    parent: "log",

    actor: "reader",
    status: "open",
  }));
  const events: Event[] = [
    ...history,
    ...links,
    { ...sample.note, id: "read", parent: "c" },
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
import { impact, connections } from "./events.ts";
const investigation = [
  ...history,
  { ...sample.passage, id: "check", parent: "log", title: "The flight left" },
  {
    ...sample.finding,
    id: "proof",

    parent: "cargo",
    links: ["check"],
    relation: "contradicts" as const,
    title: "Cargo departed",
  },
  {
    ...sample.report,
    id: "final",

    parent: "claim",
    links: ["proof"],
    title: "Open for cargo",
  },
  { ...sample.correction, id: "revise", parent: "log", title: "Wrong log" },
  {
    ...sample.finding,
    id: "later",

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
        ...sample.lead,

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
    ...sample.source,
    id: "e1",

    parent: "claim",
    title: "News report",
  };
  const link = {
    ...sample.lead,
    id: "e2",

    actor: "reader",
    parent: "e1",
    title: "Flight log",
    url: "https://example.org",
  };
  const path = [
    history[0],
    log,
    link,
    { ...sample.note, id: "e3", parent: "e2", url: link.url },
    { ...sample.source, id: "e4", parent: "e3", url: link.url },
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
    { ...sample.source, id: "article", parent: "claim" },
    {
      ...sample.lead,
      id: "link",

      actor: "reader",
      parent: "article",
      url: "https://example.org/log",
    },
    {
      ...sample.note,
      id: "request",

      parent: "article",
      url: "https://example.org/log",
    },
    {
      ...sample.source,
      id: "log",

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
import { references } from "./events.ts";
test("numbered references resolve independently of graph selection and ignore URL fragments", () => {
  assert.deepEqual(
    references(history, "Compare #04 with #02 and #04. https://example.org/#1"),
    ["log", "cargo"],
  );
  assert.throws(() => references(history, "#00 was wrong"), /Unknown/);
  assert.throws(() => references(history, "Check #50"), /Unknown/);
});
test("findings distinguish support, contradiction and non-decisive evidence", () => {
  const glyph = (relation: Event<"finding">["relation"] | undefined) =>
    mapEvents(
      [Object.assign({ ...sample.finding, id: "f" }, { relation })],
      new Set(),
    ).f.icon();
  assert.match(glyph("contradicts"), /M8 8l8 8M16 8l-8 8/);
  assert.match(glyph("supports"), /M8 12l3 3 6-7/);
  for (const relation of ["context", "insufficient", undefined] as const) {
    assert.notEqual(glyph(relation), glyph("supports"));
    assert.notEqual(glyph(relation), glyph("contradicts"));
  }
});
test("every investigation node has an identifiable icon", () => {
  const types = [
    "claim",
    "question",
    "instruction",
    "message",
    "source",
    "search",
    "finding",
    "correction",
    "report",
    "stop",
    "lead",
    "gap",
    "passage",
    "note",
  ] as const;
  const icons = types.map((type) =>
    mapEvents(
      [{ ...sample[type], id: "one", title: type }],
      new Set(),
    ).one.icon(),
  );
  assert.ok(icons.every((icon) => icon?.includes("<svg")));
  assert.equal(new Set(icons).size, types.length);
});

test("a verdict belongs to the claim while its evidence follows only its cited premises", () => {
  const final = investigation.find((e) => e.id === "final");
  assert.ok(final?.type === "report");
  const report = {
    ...final,
    parent: "cargo",
    links: ["proof", "missing"],
  };
  const events: Event[] = [
    ...investigation.filter((e) => e.id !== "final"),
    { ...sample.gap, id: "missing", parent: "cargo", title: "Unknown period" },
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
  const relations: Event<"finding">["relation"][] = [
    "supports",
    "contradicts",
    "context",
    "insufficient",
  ];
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
        ...sample.finding,

        id: relation,
        relation,
        parent: "q",
        links: ["p", "other"],
      }));
    for (const order of [findings, [...findings].reverse()]) {
      const events: Event[] = [
        { ...sample.claim, id: "claim" },
        { ...sample.question, id: "q", parent: "claim" },
        { ...sample.search, id: "s", parent: "q" },
        { ...sample.source, id: "doc", parent: "s" },
        { ...sample.passage, id: "p", parent: "doc" },
        { ...sample.passage, id: "other", parent: "claim" },
        ...order,
        {
          ...sample.finding,
          id: "old",

          status: "outdated",
          parent: "q",
          links: ["p"],
          relation: "supports" as const,
        },
        {
          ...sample.finding,
          id: "stopped",

          status: "stopped",
          parent: "q",
          links: ["p"],
          relation: "contradicts" as const,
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
    { ...sample.claim, id: "claim" },
    { ...sample.source, id: "s", parent: "claim" },
    { ...sample.observation, id: "o", parent: "s" },
    { ...sample.assertion, id: "a", parent: "o", links: ["o"] },
    {
      ...sample.finding,
      id: "f",

      parent: "claim",
      links: ["a"],
      relation: "supports" as const,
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
  const events: Event[] = [
    { ...sample.claim, id: "claim" },
    { ...sample.question, id: "q", parent: "claim" },
    { ...sample.gap, id: "gap", parent: "claim" },
    {
      ...sample.finding,
      id: "f",

      parent: "claim",
      checks: [
        {
          target: "q",
          role: "unit",
          status: "ambiguous" as const,
          reason: "unknown",
        },
      ],
      resolves: ["gap"],
    },
    { ...sample.report, id: "r", parent: "claim", links: ["f"] },
  ];
  for (const parent of ["q", "gap"]) {
    const history = [...events, { ...sample.correction, id: "c", parent }];
    assert.deepEqual(impact(history, "c"), ["f", "r"]);
    assert.ok(connections(events, "f").some((r) => r.id === parent));
    assert.ok(connections(events, parent).some((r) => r.id === "f"));
  }
});

test("progress notes do not become claim branches or connections when expanded", () => {
  const events: Event[] = [
    { ...sample.claim, id: "root", title: "Closed?" },
    {
      ...sample.note,
      id: "note",

      actor: "investigator",
      title: "Investigator",
      detail: "Checking records.",
      parent: "root",
    },
    {
      ...sample.note,
      id: "read",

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
  const question = { ...sample.question, id: "q", title: "When?" };
  const note = {
    ...sample.note,

    actor: "investigator",
    id: "n",
    title: "The narrower reading",
    links: ["s"],
    parent: "q",
  };
  const cards = mapEvents(
    [
      question,
      { ...sample.source, id: "s", parent: "q", title: "Schedule" },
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
  ] as const) {
    const card = mapEvents(
      [{ ...sample.finding, id: "f", relation }],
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
