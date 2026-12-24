import { test, vi } from "vitest";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { openCases } from "../adapters/workspace.ts";

async function setup(t, options = {}) {
  const dir = await mkdtemp(join(tmpdir(), "local-airport-"));
  const app = openCases({ dir, ...options });
  t.onTestFinished(async () => {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  });
  return { dir, app };
}
test("airport connects an actual quoted passage to the report and reopens offline", async (t) => {
  const { app, dir } = await setup(t);
  const initial = await app.create({ provider: "airport" });
  const result = await app.idle(initial.id);
  assert.equal(result.status, "done", JSON.stringify(result.events.at(-1)));
  assert.equal(
    result.events.find((e) => e.type === "report").title,
    "North Bay Airport stayed open to cargo flights on 12 May",
  );
  const { reportText } = await import("../web/journal.ts");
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
import { recorded } from "../fixtures/airport.js";
import { createResearch } from "../adapters/research/index.ts";
function fake(turns, services = {}) {
  return {
    providers: { connect: async () => ({ ...recorded(turns), ...services }) },
    research: (options) => ({ ...createResearch(options), ...services }),
  };
}
const input = { provider: "openrouter", text: "Did cargo flights stop?" };
const document = {
  name: "source.txt",
  type: "text/plain",
  data: Buffer.from("NB24 departed").toString("base64"),
};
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
test("stop and correct before a late return, and keep a changed conclusion open", async (t) => {
  const started = Promise.withResolvers(),
    release = Promise.withResolvers();
  const seen = [];
  const { app } = await setup(
    t,
    fake(
      (messages) => {
        seen.push(messages);
        const calls = [
          [
            "record",
            {
              type: "question",
              title: "Cargo?",
              parent: "claim",
              detail: "Check the log.",
            },
          ],
          [
            "read",
            {
              url: "https://example.org",
              purpose: "Look for cargo",
              parent: "e1",
            },
          ],
          [
            "search",
            { query: "cargo", parent: "e1", purpose: "Find alternatives" },
          ],
        ];
        calls.splice(2, 0, [
          "classify",
          { message: "e3", intent: "correction" },
        ]);
        return [calls[seen.length - 1] ?? "Unresolved"];
      },
      {
        read: async () => {
          started.resolve();
          await release.promise;
          return { title: "Log", text: "Old log", origin: "direct", cost: 0 };
        },
        search: async () => assert.fail("stopped search"),
      },
    ),
  );
  const { id } = await app.create(input);
  await started.promise;
  await app.act(id, { action: "message", target: "claim", text: "13 May" });
  await app.act(id, { action: "stop", target: "e1" });
  release.resolve();
  const result = await app.idle(id);
  assert.equal(result.events.find((e) => e.title === "Log").status, "stopped");
  assert.equal(result.events.find((e) => e.id === "e1").status, "stopped");
  assert.match(JSON.stringify(seen[2]), /13 May/);
  assert.ok(!result.events.some((e) => e.type === "search"));
});

test("a paused case reopens without work, then continues only on explicit resume", async (t) => {
  const started = Promise.withResolvers();
  let reads = 0,
    turns = 0;
  const options = fake(
    (messages) => {
      turns++;
      return messages.some((m) => m.role === "assistant")
        ? ["Source unavailable."]
        : [
            [
              "read",
              {
                parent: "claim",
                url: "https://example.org",
                purpose: "Check cargo",
              },
            ],
          ];
    },
    {
      read: async (_, { signal }) => {
        reads++;
        started.resolve();
        await new Promise((resolve) =>
          signal.addEventListener("abort", resolve),
        );
        signal.throwIfAborted();
      },
    },
  );
  const { app, dir } = await setup(t, options);
  const { id } = await app.create(input);
  await started.promise;
  assert.equal((await app.act(id, { action: "pause" })).status, "paused");
  await app.close();
  const viewer = openCases({ dir, ...options });
  t.onTestFinished(() => viewer.close());
  assert.equal(viewer.get(id).status, "paused");
  await assert.rejects(viewer.act(id, { action: "message", text: "Find it" }));
  assert.equal(turns, 1);
  await viewer.act(id, { action: "resume" });
  const final = await viewer.idle(id);
  assert.equal(final.status, "incomplete");
  assert.equal(turns, 2);
  assert.equal(reads, 1);
  assert.ok(
    final.events.some(
      (e) => e.status === "failed" || e.status === "interrupted",
    ),
  );
});
test("image observations reach the text model and the saved image stays local", async (t) => {
  let prompt, priorImage, reply;
  const { app } = await setup(
    t,
    fake(
      (messages) => {
        if (priorImage) {
          const last = messages.at(-1);
          if (last.role !== "toolResult")
            return [
              [
                "prior",
                {
                  parent: "claim",
                  purpose: "Inspect the banner",
                  query: "Flights",
                  caseId: priorImage,
                  sourceId: "e1",
                },
              ],
            ];
          if (reply) return ["Done."];
          reply = JSON.parse(last.content[0].text);
          if (reply.regions)
            return [
              [
                "quote",
                {
                  parent: reply.id,
                  region: 0,
                  quote: reply.regions[0].text,
                  title: "Banner",
                },
              ],
            ];
          return ["No regions."];
        }
        prompt = JSON.stringify(messages);
        return ["Date unknown."];
      },
      {
        interpret: async () => ({
          text: "Flights cancelled",
          regions: [
            {
              location: "Banner",
              text: "Flights cancelled",
              description: "",
              uncertainty: "Date obscured",
            },
          ],
          observations: ["The date is obscured."],
          reader: "reader",
          cost: 0.04,
        }),
      },
    ),
  );
  const image = {
    name: "closure.png",
    type: "image/png",
    data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
  };
  const { id } = await app.create({ ...input, files: [image] });
  const result = await app.idle(id);
  assert.match(prompt, /Flights cancelled/);
  assert.match(prompt, /regions.*Banner/);
  assert.match(prompt, /obscured/);
  assert.ok(!prompt.includes(image.data));
  assert.equal(result.cost, 0.04);
  assert.equal(result.events[1].mime, "image/png");
  assert.equal(result.events[1].regions[0].uncertainty, "Date obscured");
  assert.ok(!JSON.stringify(result).includes(image.data));
  assert.equal(
    (await app.original(id, "e1")).bytes.toString("base64"),
    image.data,
  );
  priorImage = id;
  const copied = await app.idle((await app.create(input)).id);
  assert.deepEqual(reply.regions, result.events[1].regions);
  assert.equal(
    copied.events.find((e) => e.type === "observation").quote,
    "Flights cancelled",
  );
});
test("a budget pause lets the user raise the threshold and retry the investigation", async (t) => {
  let turns = 0,
    searches = 0;
  const { app } = await setup(
    t,
    fake(
      () => {
        turns++;
        return turns === 1
          ? [
              [
                "search",
                { query: "records", parent: "claim", purpose: "Find records" },
              ],
            ]
          : ["No evidence."];
      },
      {
        search: async () => {
          searches++;
          return { results: [], cost: 0.007 };
        },
      },
    ),
  );
  const { id } = await app.create({ ...input, budget: 0.001 });
  assert.equal((await app.idle(id)).status, "paused");
  assert.equal(turns, 1);
  assert.equal(searches, 0);
  await app.act(id, { action: "resume", budget: 1 });
  assert.equal((await app.idle(id)).status, "incomplete");
  assert.equal(turns, 2);
});
test("pursuing a saved lead after completion preserves the earlier history and target", async (t) => {
  let prompt;
  const { app } = await setup(
    t,
    fake((messages) => {
      prompt = JSON.stringify(messages);
      return messages.some((m) => m.role === "assistant")
        ? ["Saved."]
        : [
            [
              "record",
              {
                type: "lead",
                parent: "claim",
                title: "Check the log",
                detail: "Inspect it.",
              },
            ],
          ];
    }),
  );
  const { id } = await app.create(input);
  await app.idle(id);
  await app.act(id, { action: "pursue", target: "e1" });
  const result = await app.idle(id);
  assert.equal(result.events[1].status, "pursued");
  assert.match(prompt, /pursue/i);
  assert.equal(
    result.events.find((e) => e.type === "instruction").parent,
    "e1",
  );
});
test("late pause never starts another turn and an immediate pause retains the submission", async (t) => {
  let messages;
  const { app } = await setup(
    t,
    fake((ms) => {
      messages = ms;
      return ["Finished."];
    }),
  );
  const { id, revision } = await app.create(input);
  await app.act(id, { action: "pause" });
  await app.act(id, { action: "resume" });
  const done = await app.idle(id);
  assert.match(JSON.stringify(messages) || "", /cargo/);
  assert.ok(done.revision > revision);
  assert.equal((await app.act(id, { action: "pause" })).status, "incomplete");
});
test("correction while reading preserves an outdated capture and exposes citation leads on fresh reads", async (t) => {
  const started = Promise.withResolvers(),
    release = Promise.withResolvers();
  let turn = 0;
  const { app } = await setup(
    t,
    fake(
      () =>
        ++turn === 2
          ? [["classify", { message: "e2", intent: "correction" }]]
          : turn <= 3
            ? [
                [
                  "read",
                  {
                    url: "https://example.org",
                    parent: "claim",
                    purpose: "Check original",
                  },
                ],
              ]
            : ["Done."],
      {
        read: async () => {
          started.resolve();
          await release.promise;
          return {
            text: "text",
            title: "Log",
            origin: "direct",
            links: [{ url: "https://example.org/schedule", text: "Schedule" }],
          };
        },
      },
    ),
  );
  const { id } = await app.create(input);
  await started.promise;
  await app.act(id, { action: "message", text: "13 May" });
  release.resolve();
  const { events } = await app.idle(id);
  assert.equal(events.find((e) => e.type === "source").status, "outdated");
  assert.ok(
    events.some((e) => e.type === "lead" && e.url.endsWith("/schedule")),
  );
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
test("unreadable documents are explicit gaps", async (t) => {
  const { app } = await setup(
    t,
    fake(() => ["No evidence."]),
  );
  const { id } = await app.create({
    ...input,
    files: [
      {
        name: "empty.pdf",
        type: "application/pdf",
        data: Buffer.from("%PDF-").toString("base64"),
      },
    ],
  });
  assert.ok(
    (await app.idle(id)).events.some(
      (e) => e.type === "gap" && e.parent === "e1",
    ),
  );
});
test("disconnect during interpretation stops later images and the investigator", async (t) => {
  const started = Promise.withResolvers();
  let reads = 0,
    turns = 0;
  const { app } = await setup(t, {
    defer: true,
    ...fake(
      () => {
        turns++;
        return ["Done."];
      },
      {
        interpret: async (_, { signal }) => {
          reads++;
          started.resolve();
          await new Promise((resolve) =>
            signal.addEventListener("abort", resolve),
          );
          throw Object.assign(Error("Interrupted"), { uncertain: true });
        },
      },
    ),
  });
  const image = {
    name: "closure.png",
    type: "image/png",
    data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
  };
  const task = app.create({ ...input, files: [image, image] });
  const result = await Promise.race([task, started.promise]);
  assert.equal(reads, 0);
  const leave = app.watch(result.id, () => {}, result.start);
  await started.promise;
  leave();
  const state = await app.idle(result.id);
  assert.equal(state.status, "paused");
  assert.equal(state.uncertain, true);
  assert.equal(reads, 1);
  assert.equal(turns, 0);
});
test("a turn without an OpenRouter receipt or cost marks spending uncertain", async (t) => {
  const { app } = await setup(
    t,
    fake(() => ["Finished."]),
  );
  const { id } = await app.create(input);
  assert.equal((await app.idle(id)).uncertain, true);
});
test("correcting a pending direct read prevents new paid fallback work", async (t) => {
  const started = Promise.withResolvers(),
    release = Promise.withResolvers();
  let calls = 0;
  const options = fake((ms) =>
    ms.some((m) => m.role === "assistant")
      ? ["Done."]
      : [
          [
            "read",
            {
              parent: "claim",
              url: "https://example.org/notice",
              purpose: "Check the date",
            },
          ],
        ],
  );
  options.research = (config) =>
    createResearch({
      ...config,
      apiKey: "fictional",
      download: async () => {
        started.resolve();
        await release.promise;
        throw Error("HTTP 404");
      },
      fetch: async () => {
        calls++;
        throw Error("Unexpected fallback");
      },
    });
  const { app } = await setup(t, options);
  const { id } = await app.create(input);
  await started.promise;
  await app.act(id, { action: "message", text: "13 May" });
  release.resolve();
  await app.idle(id);
  assert.equal(calls, 0);
});
test("parallel direct reads cannot reserve the same fallback budget", async (t) => {
  let calls = 0;
  const options = fake((ms) =>
    ms.some((m) => m.role === "assistant")
      ? ["Done."]
      : ["a", "b"].map((p) => [
          "read",
          { parent: "claim", url: "https://example.org/" + p, purpose: p },
        ]),
  );
  options.research = (config) =>
    createResearch({
      ...config,
      apiKey: "fictional",
      download: async () => {
        throw Error("HTTP 404");
      },
      fetch: async (_, init) => {
        calls++;
        return Response.json({
          results: [{ url: JSON.parse(init.body).urls[0], text: "Flight log" }],
        });
      },
    });
  const { app } = await setup(t, options);
  const { id } = await app.create({ ...input, budget: 0.001 });
  const result = await app.idle(id);
  assert.equal(calls, 1);
  assert.equal(result.cost, 0.001);
  assert.equal(result.status, "paused");
});
test("pausing an active model request preserves the unknown charge on reopen", async (t) => {
  const started = Promise.withResolvers();
  const connection = recorded(() => []);
  connection.models.streamSimple = (_, __, { signal }) => ({
    async *[Symbol.asyncIterator]() {
      started.resolve();
      await new Promise((resolve) => signal.addEventListener("abort", resolve));
    },
    result: () => ({ stopReason: "aborted" }),
  });
  const { app, dir } = await setup(t, {
    providers: { connect: async () => connection },
  });
  const { id } = await app.create(input);
  await started.promise;
  await app.act(id, { action: "pause" });
  await app.close();
  const viewer = openCases({ dir });
  t.onTestFinished(() => viewer.close());
  assert.equal(viewer.get(id).uncertain, true);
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
test("a gap on a stopped thread cannot authorize a new read", async (t) => {
  let calls = 0,
    turn = 0;
  const started = Promise.withResolvers(),
    release = Promise.withResolvers();
  const options = fake(
    () =>
      [
        [
          [
            "record",
            {
              parent: "claim",
              type: "question",
              title: "Cargo?",
              detail: "Check log.",
            },
          ],
        ],
        [
          [
            "read",
            {
              parent: "e1",
              url: "https://example.org/log",
              purpose: "Check record",
            },
          ],
        ],
        [
          [
            "read",
            {
              parent: "e3",
              url: "https://example.org/new",
              purpose: "Try again",
            },
          ],
        ],
        ["Done."],
      ][turn++],
    {
      read: async () => {
        calls++;
        started.resolve();
        await release.promise;
        throw Error("Unavailable");
      },
    },
  );
  const { app } = await setup(t, options);
  const { id } = await app.create(input);
  await started.promise;
  await app.act(id, { action: "stop", target: "e1" });
  release.resolve();
  await app.idle(id);
  assert.equal(calls, 1);
});
test("PDF passage carries the exact cited page for inspection", async (t) => {
  const { app } = await setup(
    t,
    fake(
      (ms) =>
        ms.some((m) => m.role === "assistant")
          ? ["Done."]
          : [["quote", { parent: "e1", title: "Departure", quote: "Flight" }]],
      {
        upload: async () => ({
          origin: "upload",
          mime: "application/pdf",
          title: "Log",
          pages: ["Introduction", "Flight confirmed"],
          text: "Introduction Flight confirmed",
        }),
      },
    ),
  );
  const { id } = await app.create({ ...input, files: [document] });
  const { events } = await app.idle(id);
  assert.deepEqual(events[1].pages, ["Introduction", "Flight confirmed"]);
  assert.equal(events[2].pageText, "Flight confirmed");
});
test("the investigator classifies messages against their original targets and preserves references", async (t) => {
  const { app } = await setup(t);
  const { id } = await app.create({ provider: "airport" });
  await app.idle(id);
  for (const [text, intent] of [
    ["What about #04 and #05, #04 and https://example.org/#1?", "question"],
    ["Check cargo.", "instruction"],
    ["I meant 13 May.", "correction"],
  ]) {
    const sent = await app.act(id, {
      action: "message",
      text,
      target: "claim",
    });
    assert.equal(sent.events.at(-1).type, "message");
    const done = await app.idle(id);
    if (intent === "correction") assert.equal(done.status, "incomplete");
    const e = done.events.find((event) => event.title === text);
    assert.equal(e.intent, intent);
    assert.equal(e.parent, "claim");
    if (intent === "question")
      assert.deepEqual(e.references, [
        { label: "#04", id: done.events[3].id },
        { label: "#05", id: done.events[4].id },
      ]);
    assert.equal(
      done.events.find((event) => event.type === "report").status,
      intent === "correction" ? "outdated" : undefined,
    );
  }
});
test("unclassified messages block further research and surface a missing classification", async (t) => {
  let reads = 0;
  const { app } = await setup(
    t,
    fake(
      (ms) =>
        ms.filter((m) => m.role === "user").length === 2 &&
        !ms.some((m) => m.role === "toolResult")
          ? [
              [
                "read",
                {
                  parent: "claim",
                  url: "https://example.org",
                  purpose: "Read",
                },
              ],
            ]
          : ["Done."],
      {
        read: async () => {
          reads++;
          throw Error("unexpected");
        },
      },
    ),
  );
  const { id } = await app.create(input);
  await app.idle(id);
  await app.act(id, { action: "message", text: "Wrong day" });
  const done = await app.idle(id);
  assert.equal(reads, 0);
  assert.equal(done.status, "failed");
});

test("a follow-up question cannot run research or replace the report, even with parallel tool calls", async (t) => {
  const record = (type, title) => [
    "record",
    {
      type,
      title,
      parent: "claim",
      detail: title,
      ...(type === "report"
        ? { links: ["e1"], classification: "Not Enough Evidence" }
        : {}),
    },
  ];
  let searches = 0;
  const turns = [
    [record("gap", "Missing dates")],
    [record("report", "Dates unknown")],
    ["Done"],
    [
      ["classify", { message: "e3", intent: "question" }],
      record("question", "Where?"),
    ],
    [["search", { parent: "claim", purpose: "Search", query: "airport" }]],
    [record("report", "Reply")],
    ["The dates were missing."],
    [["classify", { message: "e5", intent: "instruction" }]],
    [record("report", "Revised")],
    ["Done"],
  ];
  const { app } = await setup(
    t,
    fake(() => turns.shift() ?? ["End"], {
      search: async () => {
        searches++;
        return { cost: 0, results: [] };
      },
    }),
  );
  const { id } = await app.create(input);
  const original = await app.idle(id);
  assert.equal(original.status, "done");
  await app.act(id, { action: "message", text: "Why?" });
  const result = await app.idle(id);
  assert.equal(searches, 0);
  assert.deepEqual(result.events.slice(0, 3), original.events);
  assert.deepEqual(
    result.events.slice(3).map((e) => [e.type, e.parent]),
    [
      ["message", "claim"],
      ["note", "e3"],
    ],
  );
  assert.equal(result.events.at(-1).detail, "The dates were missing.");
  const { graphJSON } = await import("../projections/archive.ts");
  assert.equal(graphJSON(result), graphJSON(original));
  await app.act(id, { action: "message", text: "Revise the report." });
  assert.equal((await app.idle(id)).events.at(-1).title, "Revised");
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
  const { openArchive, archive } = await import("../projections/archive.ts");
  assert.equal(openArchive(archive(result)).endPublishedDate, endPublishedDate);
});

test("resuming an incomplete check after an answer allows investigation again", async (t) => {
  const turns = [
    ["Missing schedule"],
    [["classify", { message: "e2", intent: "question" }]],
    ["No schedule"],
    [
      [
        "record",
        {
          parent: "claim",
          type: "gap",
          title: "Missing schedule",
          detail: "No public record",
        },
      ],
    ],
    ["Done"],
  ];
  const { app } = await setup(
    t,
    fake(() => turns.shift() ?? ["End"]),
  );
  const { id } = await app.create(input);
  await app.idle(id);
  await app.act(id, { action: "message", text: "What is missing?" });
  await app.idle(id);
  await app.act(id, { action: "resume" });
  assert.ok((await app.idle(id)).events.some((e) => e.type === "gap"));
});

test("overlapping questions keep the follow-up read-only", async (t) => {
  const steps = [
    ["Initial answer"],
    [["classify", { message: "e2", intent: "question" }]],
    [["classify", { message: "e3", intent: "question" }]],
    [
      [
        "record",
        {
          type: "gap",
          title: "Unexpected gap",
          detail: "Not evidence",
          parent: "claim",
        },
      ],
    ],
    ["Combined reply"],
  ];
  const { app } = await setup(
    t,
    fake(() => steps.shift() ?? ["End"]),
  );
  const { id } = await app.create(input);
  await app.idle(id);
  await app.act(id, { action: "message", text: "Where?" });
  let second;
  app.watch(id, (state) => {
    if (
      !second &&
      state.events.at(-1).intent === "question" &&
      state.events.length === 3
    )
      second = app.act(id, { action: "message", text: "When?" });
  });
  const result = await app.idle(id);
  assert.ok(second);
  await second;
  assert.equal(
    result.events.some((e) => e.type === "gap"),
    false,
  );
  assert.equal(result.events.at(-1).parent, "e3");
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

test("a failed terminal save ends the stream without claiming durable completion", async (t) => {
  const { DatabaseSync } = await import("node:sqlite");
  const { app, dir } = await setup(t);
  const db = new DatabaseSync(join(dir, "investigations.sqlite"));
  db.exec(
    "CREATE TRIGGER fail BEFORE INSERT ON investigations WHEN json_extract(new.data,'$.status')!='running' BEGIN SELECT RAISE(FAIL,'PRIVATE_MARKER'); END",
  );
  db.close();
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const { id } = await app.create({ provider: "airport" });
  const states = [];
  app.watch(id, (s) => states.push(s));
  const result = await app.idle(id);
  assert.equal(result.status, "failed");
  assert.equal(states.at(-1).failure.code, "save_failed");
  assert.deepEqual(states.at(-1).failures.at(-1), result.failure);
  assert.equal(app.busy(), false);
  assert.equal(app.get(id).status, "paused");
  assert.equal(log.mock.calls.length, 1);
  assert.match(
    log.mock.calls[0][0],
    new RegExp(result.failure.incidentId),
  );
  assert.doesNotMatch(
    JSON.stringify([states, log.mock.calls[0]]),
    /PRIVATE_MARKER/,
  );
});

test("failed attempts survive resume without stale warnings or provider guesses", async (t) => {
  let n = 0;
  const { app } = await setup(t, {
    defer: true,
    providers: {
      async connect() {
        if (++n === 2) throw Error("PRIVATE_MARKER");
        return {
          get models() {
            throw Error("setup");
          },
        };
      },
    },
  });
  const { id, start } = await app.create(input);
  app.watch(id, () => {}, start);
  const failed = await app.idle(id);
  assert.equal(failed.failure.stage, "connect");
  const retry = await app.act(id, { action: "resume" });
  assert.equal(retry.failure, undefined);
  assert.equal(retry.error, undefined);
  app.watch(id, () => {}, retry.start);
  await app.idle(id);
  const saved = app.get(id);
  assert.deepEqual(
    saved.failures.map((f) => f.stage),
    ["connect", "runtime"],
  );
  assert.doesNotMatch(JSON.stringify(saved), /PRIVATE_MARKER|Check access/);
});

test("malformed Exa responses stay out of the model, log and portable archive", async (t) => {
  const { archive } = await import("../projections/archive.ts");
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  let reply;
  const { app } = await setup(t, {
    ...fake((messages) => {
      if (messages.at(-1).role === "toolResult") {
        reply = messages.at(-1);
        return ["Done."];
      }
      return [
        ["search", { query: "flight", purpose: "lookup", parent: "claim" }],
      ];
    }),
    research: (o) =>
      createResearch({
        ...o,
        apiKey: "fictional",
        fetch: async () => new Response("PRIVATE_MARKER"),
      }),
  });
  const result = await app.idle((await app.create(input)).id);
  assert.equal(reply.isError, true);
  assert.doesNotMatch(
    JSON.stringify([
      reply,
      archive(result),
      log.mock.calls,
    ]),
    /PRIVATE_MARKER/,
  );
  assert.equal(log.mock.calls.length, 1);
});

test("failed resume setup releases the guest admission", async (t) => {
  const { DatabaseSync } = await import("node:sqlite");
  let active = false;
  const hosted = {
    checkSession() {},
    onIdle() {},
    begin() {
      if (active) throw Error("Already active");
      active = true;
      return {
        release() {
          active = false;
        },
        research: (dir) => createResearch({ dir }),
        blocked: () => false,
        connect: async () => recorded(() => ["Done."]),
      };
    },
  };
  const { app, dir } = await setup(t, { hosted });
  const { id } = await app.create(input);
  await app.idle(id);
  const db = new DatabaseSync(join(dir, "investigations.sqlite"));
  db.exec(
    "CREATE TRIGGER fail BEFORE INSERT ON investigations BEGIN SELECT RAISE(FAIL,'simulation'); END",
  );
  await assert.rejects(app.act(id, { action: "resume" }), /simulation/);
  db.exec("DROP TRIGGER fail");
  db.close();
  await app.act(id, { action: "resume" });
  await app.idle(id);
  assert.equal(active, false);
});
