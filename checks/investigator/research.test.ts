import type { RecordedTurns } from "../../fixtures/airport.ts";
import { present } from "../fixtures/present.ts";
import { toolData, toolResult, type ToolResult } from "../fixtures/messages.ts";
import { test, vi } from "vitest";
import assert from "node:assert/strict";
import { createResearch } from "../../adapters/research/index.ts";
import { document, fake, input, setup } from "./fixtures.ts";

test("blank tool chatter is skipped and missing Exa configuration is not retried as a new query", async (t) => {
  const replies: ToolResult[] = [];
  const { app } = await setup(
    t,
    fake((messages) => {
      const last = toolResult(messages.at(-1));
      if (last) replies.push(last);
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
    const problem = toolData(r);
    assert.equal(r.isError, true);
    assert.equal(problem.retryable, false);
    assert.match(present(problem.error), /ARMILLARY_EXA_API_KEY/);
    assert.match(present(problem.action), /direct/i);
  }
});

test("correction while reading preserves an outdated capture and exposes citation leads on fresh reads", async (t) => {
  const started = Promise.withResolvers<void>(),
    release = Promise.withResolvers<void>();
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
            at: "2026-01-01T00:00:00.000Z",
            links: [{ url: "https://example.org/schedule", label: "Schedule" }],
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
  assert.equal(events.find((e) => e.type === "source")?.status, "outdated");
  assert.ok(
    events.some((e) => e.type === "lead" && e.url?.endsWith("/schedule")),
  );
});

test("an earlier case is consulted deliberately and its archived source retains attribution after deletion", async (t) => {
  let prior: string | undefined,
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

test("a live investigation cannot consult the fictional example by title or ID", async (t) => {
  let airport: string | undefined;
  let observed: ToolResult[] = [];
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
  assert.deepEqual(toolData(observed[0]).cases, []);
  assert.equal(observed[1].isError, true);
});

test("a gap on a stopped thread cannot authorize a new read", async (t) => {
  let calls = 0,
    turn = 0;
  const started = Promise.withResolvers<void>(),
    release = Promise.withResolvers<void>();
  const turns: ReturnType<RecordedTurns>[] = [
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
  ];
  const options = fake(() => turns[turn++], {
    read: async () => {
      calls++;
      started.resolve();
      await release.promise;
      throw Error("Unavailable");
    },
  });
  const { app } = await setup(t, options);
  const { id } = await app.create(input);
  await started.promise;
  await app.act(id, { action: "stop", target: "e1" });
  release.resolve();
  await app.idle(id);
  assert.equal(calls, 1);
});

test("the case publication cutoff travels to every Exa query and survives archival", async (t) => {
  const endPublishedDate = "2025-01-01T00:00:00.000Z",
    seen: (string | undefined)[] = [];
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
  const { openArchive, archive } = await import("../../projections/archive.ts");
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
  assert.match(present(state.events[1].detail), /cutoff/);
});

test("malformed Exa responses stay out of the model, log and portable archive", async (t) => {
  const { archive } = await import("../../projections/archive.ts");
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  let reply: ToolResult | undefined;
  const { app } = await setup(t, {
    ...fake((messages) => {
      const last = toolResult(messages.at(-1));
      if (last) {
        reply = last;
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
  assert.equal(reply?.isError, true);
  assert.doesNotMatch(
    JSON.stringify([reply, archive(result), log.mock.calls]),
    /PRIVATE_MARKER/,
  );
  assert.equal(log.mock.calls.length, 1);
});
