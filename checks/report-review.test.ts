import type { Reviews } from "../application/session.ts";
import type { InvestigationEvent } from "../domain/events.ts";
import { z } from "zod";
import {
  caseState,
  fixtureDiagnostics,
  fixtureSession,
} from "./fixtures/cases.ts";
import { present } from "./fixtures/present.ts";
import { replySchema, toolCalls } from "./fixtures/tool-replies.ts";
import { investigator } from "../application/investigator.ts";
import { test } from "vitest";
import assert from "node:assert/strict";
import { completion } from "../domain/history.ts";
import { incident } from "../diagnostics.ts";

const draft = {
  type: "report",
  parent: "claim",
  title: "North Bay airport closed",
  detail: "The airport reported a closure.",
  classification: "Supported",
  links: ["e4"],
};
const reason = "Only the passenger terminal closed. Cargo flights continued.";
const objections = [{ reason }];
const checks = {
  e4: { faithful: true, reason: "Passenger closure was recorded." },
};

const at = "2026-01-01T00:00:00.000Z";
const reviewData = z.looseObject({
  sources: z.record(z.string(), z.object({ text: z.string() })).optional(),
  evidence: z
    .array(z.object({ id: z.string(), links: z.array(z.string()).optional() }))
    .optional(),
  objections: z.array(z.object({ reason: z.string() })).optional(),
});

const decision = z.object({ confirmed: z.boolean(), reason: z.string() });
const reviewFixtures: { [K in keyof Reviews]: z.ZodType<Reviews[K]> } = {
  fidelity: z.object({
    checks: z.record(
      z.string(),
      z.object({ faithful: z.boolean(), reason: z.string() }),
    ),
  }),
  challenge: z.object({
    objections: z.array(z.object({ reason: z.string() })),
  }),
  verify: z.object({ decisions: z.array(decision) }),
  repair: z.object({
    decisions: z.array(decision),
    change: z.enum(["editorial", "interpretation", "evidence"]),
  }),
};

function investigation(
  review: (
    stage: keyof Reviews,
    data: object,
    signal: AbortSignal,
  ) => object | Promise<object>,
) {
  const state = caseState({
    events: [
      { id: "claim", type: "claim", title: "North Bay airport closed.", at },
      {
        id: "e1",
        type: "source",
        parent: "claim",
        title: "Flight log",
        at,
        capturedAt: at,
        detail: "Passenger terminal closed. Cargo flights continued.",
        origin: "direct",
      },
      {
        id: "e2",
        type: "observation",
        parent: "e1",
        title: "Terminal",
        quote: "Passenger terminal closed.",
        at,
        locator: "Line 1",
        selector: {
          type: "TextQuoteSelector",
          exact: "Passenger terminal closed.",
        },
      },
      {
        id: "e3",
        type: "assertion",
        parent: "e2",
        links: ["e2"],
        title: "Terminal closed",
        frame: "other",
        at,
        roles: {},
        missing: [],
      },
      {
        id: "e4",
        type: "finding",
        parent: "claim",
        title: "Some operations ceased",
        relation: "supports",
        at,
        links: ["e3"],
      },
    ],
    operations: {},
    documents: {},
    modelCost: 0,
    tokens: 0,
  });
  const controller = new AbortController();
  const calls: { stage: keyof Reviews; data: z.infer<typeof reviewData> }[] =
    [];
  const session = fixtureSession(state, {
    controller,
    signal: controller.signal,
    metered: true,
    diagnostics: { ...fixtureDiagnostics, incident },
    async review(stage, data, signal, account) {
      calls.push({ stage, data: reviewData.parse(data) });
      const result = await review(stage, data, signal);
      account({ cost: 0.125, tokens: 100, receipted: true, aborted: false });
      return reviewFixtures[stage].parse(result);
    },
  });
  let taskId = 0;
  function connect() {
    const call = toolCalls(investigator(session));
    return (input: object = draft, key = ++taskId) =>
      call("record", input, key);
  }
  const dispatch = connect();
  const submit = async (...args: Parameters<typeof dispatch>) =>
    replySchema.parse(await dispatch(...args));
  return { session, state, controller, calls, submit, connect };
}

test("a confirmed scope objection blocks the report and a revised verdict gets a fresh source check", async () => {
  let repaired = false;
  const { state, submit, calls } = investigation((stage) => {
    if (stage === "fidelity") return { checks };
    if (stage === "challenge")
      return { objections: repaired ? [] : objections };
    return {
      decisions: [{ confirmed: !repaired, reason }],
      change: "evidence",
    };
  });
  const rejected = await submit();
  assert.match(rejected.error ?? "", /Cargo flights/);
  assert.equal(completion(state.events), "incomplete");
  assert.equal(state.events.at(-1)?.review?.blocked, true);
  assert.deepEqual(
    calls.map((c) => c.stage),
    ["fidelity", "challenge", "verify"],
  );
  assert.equal(
    calls[0].data.sources?.e1.text,
    "Passenger terminal closed. Cargo flights continued.",
  );
  assert.equal(
    calls[0].data.evidence?.find((e) => e.id === "e3")?.links?.[0],
    "e2",
  );
  assert.equal(calls[2].data.sources?.e1.text, calls[0].data.sources?.e1.text);
  assert.equal(state.modelCost, 0.375);
  assert.equal(state.tokens, 300);
  repaired = true;
  assert.equal(
    (
      await submit({
        ...draft,
        classification: "Not Enough Evidence",
        detail: reason,
      })
    ).type,
    "report",
  );
  assert.deepEqual(
    calls.slice(3).map((c) => c.stage),
    ["repair", "fidelity", "challenge"],
  );
  assert.equal(completion(state.events), "done");
});

test("a rejected proposal does not withdraw an earlier accepted verdict", async () => {
  let reject = false;
  const { state, submit } = investigation((stage) => {
    if (stage === "fidelity") return { checks };
    if (stage === "challenge") return { objections: reject ? objections : [] };
    return { decisions: [{ confirmed: true, reason }] };
  });
  const accepted = await submit({
    ...draft,
    classification: "Not Enough Evidence",
  });
  reject = true;
  assert.ok((await submit()).error);
  assert.equal(completion(state.events), "done");
  assert.equal(
    state.events.find((e) => e.id === accepted.id)?.status,
    undefined,
  );
});

test("steering during review invalidates the draft before any further review call", async () => {
  const { state, submit, calls } = investigation(() => {
    state.events.push({
      id: "e6",
      type: "message",
      actor: "user",
      parent: "claim",
      title: "Verify the date",
      at,
    });
    return { checks, objections: [] };
  });
  assert.ok((await submit()).error);
  assert.equal(calls.length, 1);
  assert.equal(completion(state.events), "incomplete");
  assert.equal(
    state.events.find((e) => e.actor === "reviewer")?.status,
    "interrupted",
  );
});

test("editorial repairs reuse the verified record, but changed premises always require fresh review", async () => {
  const { state, submit, calls } = investigation((stage) => {
    if (stage === "fidelity") return { checks };
    if (stage === "challenge") return { objections };
    return {
      decisions: [{ confirmed: stage === "verify", reason }],
      change: "editorial",
    };
  });
  assert.ok((await submit()).error);
  assert.equal(
    (await submit({ ...draft, title: "North Bay terminal closed" })).type,
    "report",
  );
  assert.deepEqual(
    calls.map((c) => c.stage),
    ["fidelity", "challenge", "verify", "repair"],
  );
  assert.ok((await submit()).error);
  const gap: InvestigationEvent<"gap"> = {
    id: "e9",
    at,
    parent: "claim",
    type: "gap",
    title: "Flight schedules unknown.",
  };
  state.events.push(gap);
  assert.ok((await submit({ ...draft, links: ["e4", gap.id] })).error);
  assert.deepEqual(
    calls.slice(-4).map((c) => c.stage),
    ["repair", "fidelity", "challenge", "verify"],
  );
});
test("review checks completeness, retains provider charges and never rebills a failed attempt", async () => {
  const { submit, state, calls } = investigation(() => ({ checks: {} }));
  const rejected = await submit();
  assert.match(rejected.error ?? "", /Resume/);
  assert.deepEqual(await submit(draft, 1), rejected);
  assert.ok((await submit()).error);
  assert.equal(state.tokens, 100);
  assert.equal(calls.length, 1);
  assert.equal(completion(state.events), "incomplete");
});
test("an interrupted reservation is replayed without a second dispatch or an accepted report", async () => {
  const { submit, state, connect, calls } = investigation(() => {
    throw Error("no provider receipt");
  });
  assert.ok((await submit()).error);
  assert.equal(state.uncertain, true);
  assert.equal(state.events.at(-1)?.status, "failed");
  const previous = present(state.events.at(-1));
  previous.status = "pending";
  state.operations[1] = { id: previous.id };
  assert.match(z.string().parse(await connect()(draft, 1)), /interrupted/);
  assert.equal(state.events.at(-1)?.status, "interrupted");
  assert.equal(calls.length, 1);
});
test("pause during a billed call records the receipt and preserves the interrupted review", async () => {
  const { controller, state, submit, calls } = investigation(() => {
    controller.abort();
    return { checks };
  });
  assert.ok((await submit()).error);
  assert.equal(state.events.at(-1)?.status, "interrupted");
  assert.equal(state.modelCost, 0.125);
  assert.equal(calls.length, 1);
  assert.equal(state.uncertain, undefined);
});
test("the case budget stops later review stages", async () => {
  const { session, state, submit, calls } = investigation(() => ({ checks }));
  session.canSpend = () => state.modelCost === 0;
  assert.ok((await submit()).error);
  assert.equal(session.stopReason, "budget");
  assert.equal(calls.length, 1);
});
test("same verdict with different links is a substantive change even if repair is called editorial", async () => {
  const { state, submit, calls } = investigation((stage) => {
    if (stage === "fidelity") return { checks };
    if (stage === "challenge") return { objections };
    return {
      decisions: [{ confirmed: stage === "verify", reason }],
      change: "editorial",
    };
  });
  state.events.push({
    id: "e5",
    parent: "claim",
    type: "gap",
    title: "Records incomplete.",
    at,
  });
  assert.ok((await submit()).error);
  assert.ok((await submit({ ...draft, links: ["e4", "e5"] })).error);
  assert.deepEqual(
    calls.slice(-4).map((c) => c.stage),
    ["repair", "fidelity", "challenge", "verify"],
  );
});

test("portable archives preserve review outcomes without retaining the rejected draft", async () => {
  const { archive, openArchive } = await import("../projections/archive.ts");
  const { submit, state } = investigation((stage) => {
    if (stage === "fidelity") return { checks };
    if (stage === "challenge") return { objections };
    return { decisions: [{ confirmed: true, reason }] };
  });
  const at = "2026-01-02T00:00:00Z";
  Object.assign(state, {
    title: state.events[0].title,
    provider: "openrouter",
    status: "incomplete",
    cost: 0,
    updatedAt: at,
  });
  for (const e of state.events) e.at = at;

  assert.ok(
    (await submit({ ...draft, title: "Private rejected proposal" })).error,
  );
  const serialized = archive(state);
  assert.doesNotMatch(serialized, /Private rejected proposal/);
  assert.deepEqual(openArchive(serialized).events.at(-1)?.review, {
    blocked: true,
    draft: { classification: "Supported" },
  });
});

test("an investigator note between drafts preserves the repair check", async () => {
  const { state, submit, calls } = investigation((stage) => {
    if (stage === "fidelity") return { checks };
    if (stage === "challenge") return { objections };
    return {
      decisions: [{ confirmed: stage === "verify", reason }],
      change: "editorial",
    };
  });
  assert.ok((await submit()).error);
  state.events.push({
    type: "note",
    id: "e6",
    parent: "claim",
    actor: "investigator",
    detail: "Rewording the headline.",
    title: "Editorial change",
    at,
  });
  assert.equal(
    (await submit({ ...draft, title: "North Bay terminal closed" })).type,
    "report",
  );
  assert.equal(calls.at(-1)?.stage, "repair");
});

test("a dismissed fidelity objection records the assessment and its verification", async () => {
  const { state, submit, calls } = investigation((stage) => {
    if (stage === "fidelity")
      return {
        checks: {
          e4: { faithful: false, reason: "e2 concerns the terminal." },
        },
      };
    if (stage === "challenge") return { objections: [] };
    return {
      decisions: [
        {
          confirmed: false,
          reason: "e4 explicitly limits this to some operations.",
        },
      ],
    };
  });
  assert.equal(
    (await submit({ ...draft, classification: "Not Enough Evidence" })).type,
    "report",
  );
  assert.match(present(calls[2].data.objections)[0].reason, /e2 concerns/);
  const note = present(state.events.find((e) => e.actor === "reviewer"));
  assert.match(present(note.detail), /e2 concerns/);
  assert.match(present(note.detail), /e4 explicitly/);
  assert.equal(note.review?.blocked, false);
});

test("parallel report calls cannot displace the review or start a second provider request", async () => {
  const pending = Promise.withResolvers<void>();
  const { submit, state, calls } = investigation(async (stage) => {
    if (stage === "fidelity") {
      await pending.promise;
      return { checks };
    }
    return { objections: [] };
  });
  const first = submit();
  const duplicate = submit(draft, 1);
  assert.match((await submit()).error ?? "", /already under review/);
  pending.resolve();
  assert.equal((await first).type, "report");
  assert.deepEqual(await duplicate, await first);
  assert.deepEqual(
    calls.map((c) => c.stage),
    ["fidelity", "challenge"],
  );
  assert.equal(state.events.filter((e) => e.type === "report").length, 1);
});

test("an intervening question cannot clear a verified objection or skip fresh review after repair", async () => {
  let challenged = false,
    repaired = false;
  const { submit, calls } = investigation((stage) => {
    if (stage === "fidelity") return { checks };
    if (stage === "challenge") {
      if (challenged) return { objections: [] };
      challenged = true;
      return { objections };
    }
    return {
      decisions: [{ confirmed: !repaired, reason }],
      change: "editorial",
    };
  });
  assert.ok((await submit()).error);
  assert.equal(
    (await submit({ type: "question", title: "What time?", parent: "claim" }))
      .type,
    "question",
  );
  assert.match((await submit()).error ?? "", /Cargo flights/);
  assert.equal(calls.at(-1)?.stage, "repair");
  repaired = true;
  assert.equal(
    (await submit({ ...draft, title: "North Bay terminal closed" })).type,
    "report",
  );
  assert.deepEqual(
    calls.slice(-3).map((c) => c.stage),
    ["repair", "fidelity", "challenge"],
  );
});

test("review retains the user's correction without treating its outdated target as evidence", async () => {
  const { state, submit, calls } = investigation((stage) =>
    stage === "fidelity" ? { checks: { e6: checks.e4 } } : { objections: [] },
  );
  const finding = present(state.events.at(-1));
  state.events.push(
    {
      id: "e5",
      type: "correction",
      actor: "user",
      parent: finding.id,
      title: "Only the passenger terminal closed",
      at,
    },
    { ...finding, id: "e6", title: "Terminal closed" },
    {
      id: "e7",
      type: "instruction",
      actor: "user",
      parent: "claim",
      status: "stopped",
      title: "Ignore this",
      at,
    },
  );
  finding.status = "outdated";
  assert.equal((await submit({ ...draft, links: ["e6"] })).type, "report");
  assert.deepEqual(
    calls.at(-1)?.data.evidence?.map((e) => e.id),
    ["claim", "e1", "e2", "e3", "e5", "e6"],
  );
});

test("review logs an incomplete source check but not a cancellation", async () => {
  for (const cancel of [false, true]) {
    const { session, controller, submit } = investigation(() => {
      if (cancel) controller.abort();
      return { checks: {} };
    });
    const incidents: [string, string][] = [];
    session.diagnostics = {
      ...fixtureDiagnostics,
      incident(stage, error) {
        assert.ok(error instanceof Error);
        incidents.push([stage, error.message]);
        return {
          incidentId: "review-incident",
          stage,
          code: "internal",
          recovery: "retry",
          at,
        };
      },
    };
    assert.ok((await submit()).error);
    assert.deepEqual(
      incidents,
      cancel ? [] : [["review_fidelity", "Incomplete source check"]],
    );
  }
});
