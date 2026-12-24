import test from "node:test";
import assert from "node:assert/strict";
import { openCases } from "../adapters/workspace.js";
import { createResearch } from "../adapters/research/index.js";
import { setup, fake, input, document } from "./investigator-fixture.js";

test("airport connects an actual quoted passage to the report and reopens offline", async (t) => {
  const { app, dir } = await setup(t);
  const initial = await app.create({ provider: "airport" });
  const result = await app.idle(initial.id);
  assert.equal(result.status, "done", JSON.stringify(result.events.at(-1)));
  assert.equal(
    result.events.find((e) => e.type === "report").title,
    "North Bay Airport stayed open to cargo flights on 12 May",
  );
  const { reportText } = await import("../web/journal.js");
  assert.doesNotMatch(reportText(result), /Uploads/);
  const passage = result.events.find((e) => e.type === "observation");
  assert.match(passage.quote, /NB24/);
  const source = result.events.find((e) => e.id === passage.parent);
  assert.match(source.original, /original/);
  assert.match(
    (await app.original(initial.id, source.id)).bytes.toString(),
    /NB24/,
  );
  const finding = result.events.find((e) => e.type === "finding");
  const assertion = result.events.find((e) => e.type === "assertion");
  assert.deepEqual(assertion.links, [passage.id]);
  assert.deepEqual(finding.links, [assertion.id]);
  assert.ok(
    result.events.find((e) => e.type === "report").links.includes(finding.id),
  );
  assert.equal(result.cost, 0);
  await app.close();
  const viewer = openCases({ dir });
  assert.deepEqual(await viewer.get(initial.id), result);
  const [saved] = viewer.list();
  const { mapEvents } = await import("../web/events.js");
  const cards = mapEvents(result.events, new Set());
  const ids = Object.keys(cards);
  assert.deepEqual(
    saved.graph,
    ids.map((id) => {
      const e = result.events.find((e) => e.id === id);
      return [
        ids.indexOf(cards[id].parent),
        cards[id].kind,
        e.classification ?? e.relation ?? null,
      ];
    }),
  );
  assert.equal((await viewer.list()).length, 1);
  await viewer.remove(initial.id);
  assert.deepEqual(await viewer.list(), []);
  await viewer.close();
});
test("blank tool chatter is skipped and missing Exa configuration is not retried as a new query", async (t) => {
  const replies = [];
  const { app } = await setup(
    t,
    fake((messages) => {
      if (messages.at(-1).role === "toolResult") replies.push(messages.at(-1));
      if (replies.length === 2) return ["  Check public records.  "];
      return [
        "\n\n",
        [
          "search",
          {
            query: replies.length ? "other" : "first",
            purpose: "Find records",
            parent: "claim",
          },
        ],
      ];
    }),
  );
  const result = await app.idle((await app.create(input)).id);
  assert.equal(result.status, "incomplete");
  assert.deepEqual(
    result.events.filter((e) => e.type === "note").map((e) => e.detail),
    ["Check public records."],
  );
  assert.equal(result.events.filter((e) => e.type === "search").length, 1);
  assert.equal(result.cost, 0);
  assert.equal(replies.length, 2);
  for (const r of replies) {
    const problem = JSON.parse(r.content[0].text);
    assert.equal(r.isError, true);
    assert.equal(problem.retryable, false);
    assert.match(problem.error, /ARMILLARY_EXA_API_KEY/);
    assert.match(problem.action, /direct/i);
  }
});
test("classifying a claim identifies its type and explains there is no pending message", async (t) => {
  let feedback;
  const { app } = await setup(
    t,
    fake((ms) => {
      if (ms.at(-1).isError) {
        feedback = JSON.parse(ms.at(-1).content[0].text);
        return ["Stop"];
      }
      return [["classify", { message: "claim", intent: "question" }]];
    }),
  );
  await app.idle((await app.create(input)).id);
  assert.match(feedback.error, /claim \(claim\).*no pending/i);
});
test("a rejected finding and report give typed repair advice and leave a resumable incomplete case", async (t) => {
  const feedback = [];
  const record = (type, links) => [
    "record",
    {
      type,
      links,
      title: "Cargo",
      ...(type === "report" ? { classification: "Supported" } : {}),
      detail: "Check the log",
      parent: "claim",
      relation: "supports",
    },
  ];
  const steps = [
    [
      [
        "search",
        { parent: "claim", query: "airport", purpose: "Find the source" },
      ],
    ],
    [record("finding", ["e2", "e1", "missing"])],
    [record("report", ["claim"])],
    ["Looks true."],
    [
      [
        "quote",
        {
          parent: "e1",
          title: "Flight",
          quote: "NB24 departed",
          assertions: [
            {
              title: "NB24 departed",
              frame: "event",
              roles: { subject: "NB24", predicate: "departed" },
            },
          ],
        },
      ],
    ],
    [record("finding", ["e7"])],
    [record("report", ["e8"])],
    ["Done."],
  ];
  const { app } = await setup(
    t,
    fake(
      (ms) => {
        const last = ms.at(-1);
        if (last.isError) feedback.push(JSON.parse(last.content[0].text));
        return steps.shift() ?? ["Stop"];
      },
      { search: async () => ({ results: [], cost: 0 }) },
    ),
  );
  const { id } = await app.create({ ...input, files: [document] });
  const state = await app.idle(id);
  assert.equal(state.status, "incomplete");
  assert.equal(state.events.filter((e) => e.type === "execution").length, 2);
  assert.ok(!state.events.some((e) => e.type === "gap"));
  assert.deepEqual(
    feedback[0].invalid.map((i) => [i.id, i.type]),
    [
      ["e2", "search"],
      ["e1", "source"],
      ["missing", "unknown"],
    ],
  );
  assert.match(feedback[0].invalid[0].action, /read.*quote/i);
  assert.match(feedback[0].invalid[1].action, /quote/i);
  assert.match(feedback[1].invalid[0].action, /finding.*gap/i);
  assert.equal(app.list()[0].status, "incomplete");
  await app.act(id, { action: "resume" });
  const done = await app.idle(id);
  assert.equal(done.status, "done");
  assert.equal(done.events.at(-1).type, "report");
  assert.deepEqual(done.events.at(-1).links, ["e8"]);
  await assert.rejects(app.act(id, { action: "resume" }));
});
test("an unknown quote parent directs the investigator to a saved source", async (t) => {
  let feedback;
  const { app } = await setup(
    t,
    fake((ms) => {
      if (ms.at(-1).isError) {
        feedback = JSON.parse(ms.at(-1).content[0].text);
        return ["Stop"];
      }
      return [
        [
          "quote",
          { parent: "missing", title: "Quoted", quote: "No flight left" },
        ],
      ];
    }),
  );
  await app.idle((await app.create(input)).id);
  assert.match(feedback.invalid[0].action, /saved source/i);
});
test("reject invented quotations and evidence based only on a search hit", async (t) => {
  const replies = [];
  const { app } = await setup(
    t,
    fake((messages) => {
      const n = messages.filter((m) => m.role === "assistant").length;
      if (!n)
        return [
          ["quote", { parent: "e1", title: "Quoted", quote: "No flight left" }],
        ];
      replies.push(messages.at(-1));
      if (n === 1)
        return [
          [
            "record",
            {
              parent: "claim",
              type: "finding",
              title: "No departure",
              detail: "Search result",
              links: ["e1"],
              relation: "supports",
            },
          ],
        ];
      return ["No verified support."];
    }),
  );
  const { events } = await app.idle(
    (await app.create({ ...input, files: [document] })).id,
  );
  assert.equal(replies.length, 2);
  assert.ok(replies.every((r) => r.isError));
  assert.ok(
    !events.some((e) =>
      ["observation", "assertion", "finding"].includes(e.type),
    ),
  );
  assert.equal(events.filter((e) => e.type === "execution").length, 2);
  assert.ok(!events.some((e) => e.type === "gap"));
});
test("an earlier case is consulted deliberately and its archived source retains attribution after deletion", async (t) => {
  let prior,
    turn = 0;
  const { app } = await setup(
    t,
    fake((messages) => {
      if (!prior) return ["Finished."];
      if (++turn === 1)
        return [
          [
            "prior",
            {
              parent: "claim",
              purpose: "Recheck the log",
              query: "cargo",
              caseId: prior,
              sourceId: "e1",
            },
          ],
        ];
      if (turn === 2)
        return [
          ["quote", { parent: "e2", quote: "NB24", title: "Recorded flight" }],
        ];
      return ["Done."];
    }),
  );
  const first = (await app.create({ ...input, files: [document] })).id;
  await app.idle(first);
  prior = first;
  const { id } = await app.create(input);
  const { events } = await app.idle(id);
  assert.equal(events[2].fromCase, prior);
  assert.equal(events[3].quote, "NB24");
  await app.remove(prior);
  assert.match((await app.original(id, "e2")).bytes.toString(), /NB24/);
});
test("publisher links identify the checked passage, saved sources retain version and time", async (t) => {
  const { app } = await setup(t);
  const { id } = await app.create({ provider: "airport" });
  const { events } = await app.idle(id);
  assert.match(events.find((e) => e.type === "observation").url, /:~:text=/);
  assert.ok(events.find((e) => e.type === "source").sha256);
});
test("a live investigation cannot consult the fictional example by title or ID", async (t) => {
  let airport, observed;
  const { app } = await setup(
    t,
    fake((ms) => {
      const replies = ms.filter((m) => m.role === "toolResult");
      const args = {
        parent: "claim",
        query: "North Bay",
        purpose: "Find similar claims",
      };
      if (!replies.length) return [["prior", args]];
      if (replies.length === 1)
        return [["prior", { ...args, caseId: airport }]];
      observed = replies;
      return ["Done."];
    }),
  );
  airport = (await app.create({ provider: "airport" })).id;
  await app.idle(airport);
  await app.idle((await app.create(input)).id);
  assert.deepEqual(JSON.parse(observed[0].content[0].text).cases, []);
  assert.equal(observed[1].isError, true);
});
test("the case publication cutoff travels to every Exa query and survives archival", async (t) => {
  const endPublishedDate = "2025-01-01T00:00:00.000Z",
    seen = [];
  const { app } = await setup(
    t,
    fake(
      (ms) =>
        ms.some((m) => m.role === "toolResult")
          ? ["Done"]
          : ["airport", "cargo"].map((query) => [
              "search",
              { parent: "claim", purpose: "Check records", query },
            ]),
      {
        search: async (query, options) => {
          seen.push(options.endPublishedDate);
          return { cost: 0, results: [] };
        },
      },
    ),
  );
  const result = await app.idle(
    (await app.create({ ...input, endPublishedDate })).id,
  );
  assert.deepEqual(seen, [endPublishedDate, endPublishedDate]);
  const { openArchive, archive } = await import("../projections/archive.js");
  assert.equal(openArchive(archive(result)).endPublishedDate, endPublishedDate);
});

test("publication cutoff is enforced before direct reads enter the saved evidence", async (t) => {
  const endPublishedDate = "2025-05-13T00:00:00.000Z",
    url = "https://example.org/late";
  const { app: check } = await setup(t, {
    ...fake((ms) =>
      ms.some((m) => m.role === "toolResult")
        ? ["No earlier source."]
        : [["read", { url, parent: "claim", purpose: "Check records" }]],
    ),
    research: (options) =>
      createResearch({
        ...options,
        download: async () => ({
          mime: "text/html",
          body: Buffer.from(
            '<meta property="article:published_time" content="2025-05-13 15:49:53.592277+00:00"><p>Future news</p>',
          ),
        }),
      }),
  });
  const state = await check.idle(
    (await check.create({ ...input, endPublishedDate })).id,
  );
  assert.doesNotMatch(JSON.stringify(state.events), /Future news/);
  assert.match(state.events[1].detail, /cutoff/);
});
