import test from "node:test";
import assert from "node:assert/strict";
import { setup, fake, input } from "./investigator-fixture.js";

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
  const { graphJSON } = await import("../projections/archive.js");
  assert.equal(graphJSON(result), graphJSON(original));
  await app.act(id, { action: "message", text: "Revise the report." });
  assert.equal((await app.idle(id)).events.at(-1).title, "Revised");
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
