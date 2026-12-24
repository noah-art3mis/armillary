import { z } from "zod";
import { test } from "vitest";
import assert from "node:assert/strict";
import { score, replay, ollama } from "./ev2r.ts";
const at = "2025-01-01T00:00:00Z";
const claim = "Airport closed";
const ref = {
  claim,
  label: "Refuted",
  questions: [
    {
      question: "Any flights?",
      answers: [{ answer: "Yes", boolean_explanation: "Cargo flew" }],
    },
  ],
};
const events = [
  { id: "claim", type: "claim", title: claim },
  { id: "e1", type: "source", detail: "Cargo flew. Road closed. Hidden." },
  {
    id: "e2",
    parent: "e1",
    type: "passage",
    quote: "Cargo flew. Road closed.",
  },
  { id: "e3", parent: "e1", type: "passage", quote: "Hidden." },
  { id: "e4", type: "finding", relation: "supports", links: ["e2"] },
  { id: "e5", type: "finding", relation: "supports", links: ["e4", "e2"] },
  { id: "e6", type: "report", classification: "Refuted", links: ["e5"] },
].map((e) => ({
  at,
  parent: "claim",
  title: "",
  ...e,
  ...(e.id === "claim" ? { parent: undefined } : {}),
}));
const run = {
  title: claim,
  events,
  status: "done",
  cost: 0,
  provider: "airport",
  updatedAt: at,
};
const judgment = {
  predicted: [
    { id: "e2", fact: "Cargo flew", supported: true },
    { id: "e2", fact: "Road closed", supported: false },
  ],
  reference: [{ id: "q0", fact: "Cargo flew", supported: true }],
};
test("Ev2R scores both directions on unique cited passages and binds the replay to the evidence", async () => {
  const result = await score(run, ref, async (input) => {
    assert.deepEqual(input.predicted, [
      { id: "e2", text: "Cargo flew. Road closed." },
    ]);
    assert.match(input.reference[0].text, /Cargo flew/);
    assert.doesNotMatch(JSON.stringify(input), /Refuted|Hidden/);
    return { model: "fixture", judgment };
  });
  assert.equal(result.precision, 0.5);
  assert.equal(result.recall, 1);
  assert.equal(result.report, "e6");
  assert.deepEqual(
    await score(run, ref, replay({ ...result, precision: 1 })),
    result,
  );
  await assert.rejects(
    score(run, { ...ref, claim: "Other" }, replay(result)),
    /claim/,
  );
  await assert.rejects(
    score(
      run,
      {
        ...ref,
        questions: [{ question: "When?", answers: [{ answer: "Monday" }] }],
      },
      replay(result),
    ),
    /match/,
  );
  await assert.rejects(
    score(run, ref, async () => ({
      model: "fixture",
      judgment: { ...judgment, reference: [] },
    })),
    /coverage/,
  );
  await assert.rejects(
    score({ ...run, events: events.slice(0, -1) }, ref, replay(result)),
    /report/,
  );
});
test("structured local judge returns parsed facts and rejects incomplete generations", async () => {
  const judge = ollama("fixture", async (url, opts) => {
    assert.equal(url, "http://127.0.0.1:11434/api/chat");
    const body = opts?.body;
    assert.ok(typeof body === "string");
    const { format, stream, messages } = z
      .object({
        format: z.object({ type: z.string() }),
        stream: z.boolean(),
        messages: z.array(z.object({ role: z.string(), content: z.string() })),
      })
      .parse(JSON.parse(body));
    assert.equal(stream, false);
    assert.equal(format.type, "object");
    assert.equal(messages[0].role, "system");
    assert.match(messages[1].content, /Cargo flew/);
    return Response.json({
      done: true,
      model: "fixture",
      message: { content: JSON.stringify(judgment) },
    });
  });
  assert.equal((await score(run, ref, judge)).precision, 0.5);
  await assert.rejects(
    score(
      run,
      ref,
      ollama("fixture", async () =>
        Response.json({
          done: true,
          done_reason: "length",
          message: { content: "{}" },
        }),
      ),
    ),
    /incomplete/,
  );
});
test("a report citing only a gap has zero coverage without invoking a judge", async () => {
  const gap = { id: "e7", type: "gap", parent: "claim", title: "Unknown", at };
  const report = { ...events.at(-1), links: ["e7"] };
  const result = await score(
    { ...run, events: [events[0], gap, report] },
    ref,
    () => assert.fail(),
  );
  assert.equal(result.precision, null);
  assert.equal(result.recall, 0);
});
test("duplicate facts from the same passage must not inflate precision", async () => {
  const repeated = {
    ...judgment,
    predicted: [...judgment.predicted, judgment.predicted[0]],
  };
  await assert.rejects(
    score(run, ref, async () => ({ model: "test", judgment: repeated })),
    /Duplicate/,
  );
});

test("duplicate claims require the original row identity even when the dates match", async () => {
  const { scoreSaved } = await import("./ev2r.ts");
  const rows = [
    ref,
    {
      ...ref,
      questions: [{ question: "Alternate?", answers: [{ answer: "No" }] }],
    },
  ];
  const judge = async () => ({ model: "fixture", judgment });
  await assert.rejects(scoreSaved(run, rows, 0, judge), /Ambiguous/);
  const tagged = { ...run, benchmarkId: "averitec-0" };
  await assert.rejects(scoreSaved(tagged, rows, 1, judge), /row/);
  assert.equal(
    (await scoreSaved(tagged, rows, 0, judge)).benchmarkId,
    "averitec-0",
  );
});
test("gap-only reports still check replay identity", async () => {
  const gap = { id: "e7", type: "gap", parent: "claim", title: "Unknown", at };
  const report = { ...events.at(-1), links: ["e7"] };
  await assert.rejects(
    score(
      { ...run, events: [events[0], gap, report] },
      ref,
      replay({ digest: "unrelated" }),
    ),
    /match/,
  );
});
test("judge request is cancellable", async () => {
  const controller = new AbortController();
  controller.abort();
  const judge = ollama(
    "test",
    async (url, opts) => {
      assert.ok(opts?.signal);
      opts.signal.throwIfAborted();
      assert.fail();
    },
    controller.signal,
  );
  await assert.rejects(score(run, ref, judge), { name: "AbortError" });
});

test("score a shared observation through nested findings and assertions exactly once", async () => {
  const observation = {
    ...events[2],
    type: "observation",
    selector: { type: "TextQuoteSelector", exact: events[2].quote },
  };
  const assertion = {
    id: "e3",
    type: "assertion",
    at,
    parent: "e2",
    links: ["e2"],
    title: "Cargo flew",
    frame: "other",
    roles: {},
    missing: [],
  };
  const current = {
    ...run,
    events: [
      events[0],
      events[1],
      observation,
      assertion,
      { ...events[4], links: ["e3"] },
      { ...events[5], links: ["e4", "e3"] },
      events[6],
    ],
  };
  const result = await score(current, ref, async ({ predicted }) => {
    assert.deepEqual(predicted, [{ id: "e2", text: observation.quote }]);
    return { model: "fixture", judgment };
  });
  assert.equal(result.recall, 1);
});
