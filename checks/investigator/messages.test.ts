import type { RecordedTurns } from "../../fixtures/airport.ts";
import { present } from "../fixtures/present.ts";
import { toolData, toolResult } from "../fixtures/messages.ts";
import { test } from "vitest";
import assert from "node:assert/strict";
import { fake, input, setup } from "./fixtures.ts";

test("classifying a claim identifies its type and explains there is no pending message", async (t) => {
  let feedback: ReturnType<typeof toolData> | undefined;
  const { app } = await setup(
    t,
    fake((ms) => {
      const last = toolResult(ms.at(-1));
      if (last?.isError) {
        feedback = toolData(last);
        return ["Stop"];
      }
      return [["classify", { message: "claim", intent: "question" }]];
    }),
  );
  await app.idle((await app.create(input)).id);
  assert.match(present(feedback?.error), /claim \(claim\).*no pending/i);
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
    assert.equal(sent.events.at(-1)?.type, "message");
    const done = await app.idle(id);
    if (intent === "correction") assert.equal(done.status, "incomplete");
    const e = present(done.events.find((event) => event.title === text));
    assert.equal(e.intent, intent);
    assert.equal(e.parent, "claim");
    if (intent === "question")
      assert.deepEqual(e.references, [
        { label: "#04", id: done.events[3].id },
        { label: "#05", id: done.events[4].id },
      ]);
    assert.equal(
      done.events.find((event) => event.type === "report")?.status,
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
  const record = (
    type: string,
    title: string,
  ): ReturnType<RecordedTurns>[number] => [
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
  const turns: ReturnType<RecordedTurns>[] = [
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
  assert.equal(result.events.at(-1)?.detail, "The dates were missing.");
  const { graphJSON } = await import("../../projections/jsonld.ts");
  assert.equal(graphJSON(result), graphJSON(original));
  await app.act(id, { action: "message", text: "Revise the report." });
  assert.equal((await app.idle(id)).events.at(-1)?.title, "Revised");
});

test("resuming an incomplete check after an answer allows investigation again", async (t) => {
  const turns: ReturnType<RecordedTurns>[] = [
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
  const steps: ReturnType<RecordedTurns>[] = [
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
  let second: ReturnType<typeof app.act> | undefined;
  app.watch(id, (state) => {
    if (
      !second &&
      state.events.at(-1)?.intent === "question" &&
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
  assert.equal(result.events.at(-1)?.parent, "e3");
});
