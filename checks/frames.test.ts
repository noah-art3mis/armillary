import type { Description, Document } from "../domain/events.ts";
import { caseState, fixtureSession } from "./fixtures/cases.ts";
import { present } from "./fixtures/present.ts";
import { replySchema, toolCalls } from "./fixtures/tool-replies.ts";
import { investigator } from "../application/investigator.ts";
import { completion, restoreHistory, partition } from "../domain/history.ts";

import { test } from "vitest";
import assert from "node:assert/strict";
import { revise } from "../domain/investigation.ts";

const at = "2026-01-01T00:00:00.000Z";
function investigation(doc: Partial<Document> = {}) {
  const quote = "Revenue fell by 60%.";
  const state = caseState({
    events: [
      { id: "claim", type: "claim", title: quote, at },
      {
        id: "e1",
        type: "source",
        parent: "claim",
        title: "Revenue",
        origin: "upload",
        capturedAt: at,
        at,
      },
    ],
    documents: {
      e1: { title: "Revenue", at, origin: "upload", text: quote, ...doc },
    },
  });
  const dispatch = toolCalls(investigator(fixtureSession(state)));
  const call = async (...args: Parameters<typeof dispatch>) =>
    replySchema.parse(await dispatch(...args));
  const describe: Description = {
    title: quote,
    frame: "comparison",
    roles: { change: "60%", measure: "Revenue" },
  };
  const capture = (assertions: Description[] = [describe]) =>
    call("quote", { parent: "e1", title: "Revenue", quote, assertions });
  const record = (type: string, links: string[], extra = {}) =>
    call("record", {
      parent: "claim",
      type,
      title: "Check the dates",
      detail: "The statement gives no dates.",
      links,
      ...extra,
    });
  return { call, state, quote, capture, record, describe };
}

test("one observation can ground multiple assertions without losing qualifiers or guessing a comparison period", async () => {
  const { state, capture, quote, describe, call } = investigation();
  const result = await capture([
    describe,
    { title: quote, frame: "other", roles: {} },
  ]);
  assert.equal(result.type, "observation");
  assert.deepEqual(result.selector, {
    type: "TextQuoteSelector",
    exact: quote,
  });
  assert.equal(present(result.assertions).length, 2);
  const a = present(result.assertions)[0];
  assert.equal(a.type, "assertion");
  assert.deepEqual(a.links, [result.id]);
  assert.ok(a.missing.includes("comparisonPeriod"));
  assert.ok(!a.missing.includes("change"));
  assert.equal(state.events.length, 5);
  assert.deepEqual(await call("quote", {}, 1), result);
  assert.equal(state.events.length, 5);
  const later = await call("describe", {
    parent: result.id,
    assertions: [describe],
  });
  assert.deepEqual(present(later.assertions)[0].links, [result.id]);
});
test("invalid extraction leaves no partial observation and unsupported quantities are refused", async () => {
  const { capture, state, describe } = investigation();
  const invalidDescriptions: Description[] = [
    { ...describe, frame: "typo" },
    { ...describe, roles: { invented: "x" } },
    { ...describe, roles: { change: "99%" } },
    { ...describe, title: "Revenue fell by 99%." },
  ];
  for (const invalid of invalidDescriptions) {
    const result = await capture([describe, invalid]);
    assert.ok(result.error, JSON.stringify(result));
    assert.equal(state.events.at(-1)?.type, "execution");
  }
  assert.ok(
    !state.events.some(
      (e) => e.type === "observation" || e.type === "assertion",
    ),
  );
});
test("a missing material role gates the verdict even when the report omits the gap, until a sourced finding resolves it", async () => {
  const { capture, record, state, call } = investigation({
    text: "Revenue fell by 60%. Compared with May.",
  });
  const obs = await capture(),
    a = present(obs.assertions)[0];
  assert.match(
    (await record("finding", [present(obs.id)], { relation: "context" }))
      .error ?? "",
    /assertion/i,
  );
  const finding = await record("finding", [present(a.id)], {
    relation: "insufficient",
  });
  const gap = await record("gap", [present(a.id)], {
    role: "comparisonPeriod",
    material: true,
  });
  assert.equal(gap.type, "gap");
  assert.match(
    (await record("gap", [present(a.id)], { role: "measure", material: true }))
      .error ?? "",
    /missing/i,
  );
  const report = (classification: string, links: string[]) =>
    record("report", links, { classification });
  assert.match(
    (await report("Refuted", [present(finding.id)])).error ?? "",
    /comparisonPeriod/,
  );
  assert.ok((await report("Not Enough Evidence", [present(finding.id)])).error);
  assert.equal(
    (
      await report("Not Enough Evidence", [
        present(finding.id),
        present(gap.id),
      ])
    ).type,
    "report",
  );
  assert.ok(
    (
      await record("finding", [present(a.id)], {
        resolves: [gap.id],
        relation: "context",
      })
    ).error ?? "",
  );
  const duplicate = await capture([
    { frame: "event", roles: { subject: "Revenue" }, title: "Revenue fell." },
  ]);
  assert.match(
    (
      await record("finding", [present(present(duplicate.assertions)[0].id)], {
        role: "comparisonPeriod",
        resolves: [gap.id],
        relation: "context",
      })
    ).error ?? "",
    /additional evidence/,
  );
  const original = state.events[1];
  assert.equal(original.type, "source");
  original.sha256 = "same";
  state.events.push({
    ...original,
    id: "again",
    type: "source",
    parent: "claim",
    sha256: "same",
  });
  state.documents.again = state.documents.e1;
  const copy = await call("quote", {
    parent: "again",
    title: "Repeated",
    quote: "Revenue fell by 60%.",
    assertions: [
      { frame: "event", roles: { subject: "Revenue" }, title: "Revenue fell." },
    ],
  });
  assert.match(
    (
      await record("finding", [present(present(copy.assertions)[0].id)], {
        role: "comparisonPeriod",
        resolves: [gap.id],
        relation: "context",
      })
    ).error ?? "",
    /additional evidence/,
  );
  const extra = await call("quote", {
    parent: "e1",
    title: "Period",
    quote: "Compared with May.",
    assertions: [
      {
        frame: "comparison",
        roles: { comparisonPeriod: "May" },
        title: "Compared with May.",
      },
    ],
  });
  const resolution = await record(
    "finding",
    [present(present(extra.assertions)[0].id)],
    {
      role: "comparisonPeriod",
      resolves: [gap.id],
      relation: "context",
    },
  );
  assert.equal(resolution.type, "finding");
  assert.match(
    (await report("Supported", [present(finding.id)])).error ?? "",
    /resolving finding/,
  );
  const combined = await record(
    "finding",
    [present(finding.id), present(resolution.id)],
    {
      relation: "supports",
    },
  );
  assert.equal(
    (await report("Supported", [present(combined.id)])).type,
    "report",
  );
  revise(state, present(extra.id), "outdated");
  assert.equal(state.events.at(-1)?.status, "outdated");
  assert.match(
    (await report("Refuted", [present(finding.id)])).error ?? "",
    /comparisonPeriod/,
  );
});
test("visual observations preserve a reader's region and uncertainty without accepting invented content", async () => {
  const { call } = investigation({
    mime: "image/png",
    regions: [
      {
        location: "top",
        text: "Banner",
        description: "An empty terminal",
        uncertainty: "Blurry",
      },
    ],
  });
  const args = {
    parent: "e1",
    region: 0,
    title: "Terminal",
    quote: "An empty terminal",
  };
  const obs = await call("quote", args);
  assert.equal(obs.uncertainty, "Blurry");
  assert.deepEqual(obs.selector, { type: "FragmentSelector", value: "top" });
  assert.ok(
    (await call("quote", { ...args, quote: "The airport closed" })).error ?? "",
  );
});

test("a scoped comparison must address missing roles before a definitive report, without silently rewriting the submission", async () => {
  const { call, capture, record, describe, state } = investigation();
  const question = await record("question", [], { scopes: [describe] });
  const [a] = present((await capture()).assertions);
  const finding = await record("finding", [present(a.id)], {
    relation: "context",
  });
  const report = (links: string[]) =>
    record("report", links, { classification: "Refuted" });
  assert.match(
    (await report([present(finding.id)])).error ?? "",
    /baseline.*comparisonPeriod/,
  );
  assert.ok(present(question.scopes)[0].missing.includes("baseline"));
  const checks = present(question.scopes)[0].missing.map((role) => ({
    role,
    target: question.id,
    status: "immaterial",
    reason: "A complete series excludes every interval.",
  }));
  const invalid = await record("finding", [present(a.id)], {
    relation: "context",
    checks: [{ ...checks[0], target: "unknown" }],
  });
  assert.ok(invalid.error);
  const resolved = await record("finding", [present(a.id)], {
    relation: "contradicts",
    checks,
  });
  assert.equal((await report([present(resolved.id)])).type, "report");
  assert.ok((await report([present(finding.id)])).error);
  revise(state, present(question.id), "outdated");
  assert.equal(
    state.events.find((e) => e.id === resolved.id)?.status,
    "outdated",
  );
});
test("a new material gap invalidates an earlier verdict and requires a fresh report", async () => {
  const { capture, record, state } = investigation();
  const [a] = present((await capture()).assertions);
  const f = await record("finding", [present(a.id)], { relation: "supports" });
  const r = await record("report", [present(f.id)], {
    classification: "Supported",
  });
  await record("gap", [present(a.id)], { role: "baseline", material: true });
  assert.equal(state.events.find((e) => e.id === r.id)?.status, "outdated");
});
test("an open material gap cannot be closed by relabeling the missing assertion as a finding", async () => {
  const { capture, record } = investigation();
  const [a] = present((await capture()).assertions);
  const f = await record("finding", [present(a.id)], { relation: "context" });
  const gap = await record("gap", [present(a.id)], {
    role: "baseline",
    material: true,
  });
  const attempt = await record("finding", [present(f.id)], {
    role: "baseline",
    resolves: [gap.id],
    relation: "context",
  });
  assert.ok(attempt.error);
});
test("the investigator gets explicit instructions on extraction, attribution, missing roles and repair", async () => {
  const { instructions } = await import("../adapters/pi/prompt.ts");
  for (const word of [
    "scopes",
    "assertions",
    "describe",
    "material",
    "checks",
    "resolves",
    "comparisonPeriod",
    "region",
  ])
    assert.ok(instructions.includes(word), word);
  assert.doesNotMatch(instructions, /passage ID to a finding/);
});

test("a change mislabeled as measurement cannot hide comparison gaps with placeholder values", async () => {
  const { record, capture, quote } = investigation();
  const q = await record("question", [], {
    scopes: [
      {
        title: quote,
        frame: "measurement",
        roles: {
          change: "fell",
          measure: "Revenue",
          value: "60%",
          unit: "%",
          baseline: "unspecified",
          comparisonPeriod: "not given",
          time: "unknown",
        },
      },
    ],
  });
  assert.equal(present(q.scopes)[0].frame, "comparison");
  assert.equal(present(q.scopes)[0].roles.baseline, undefined);
  assert.equal(present(q.scopes)[0].roles.time, undefined);
  assert.deepEqual(present(q.scopes)[0].missing, [
    "baseline",
    "comparisonPeriod",
    "coverage",
  ]);
  const [a] = present((await capture()).assertions);
  const f = await record("finding", [present(a.id)], {
    relation: "contradicts",
  });
  const bad = await record("report", [present(f.id)], {
    classification: "Refuted",
  });
  assert.match(bad.error ?? "", /baseline.*comparisonPeriod/);
  const guidance = await record("report", [present(f.id)], {
    classification: "Refuted",
    checks: [
      {
        target: f.id,
        role: "value",
        status: "contextualized",
        value: "60%",
        reason: "A number.",
      },
    ],
  });
  assert.match(guidance.error ?? "", /finding.*target.*e2/);
  const gap = await record("gap", [present(q.id)], {
    role: "comparisonPeriod",
    material: true,
  });
  assert.equal(
    (
      await record("report", [present(f.id), present(gap.id)], {
        classification: "Not Enough Evidence",
      })
    ).type,
    "report",
  );
});
test("an unrelated observation or contradicted qualification cannot settle a missing period", async () => {
  const { record, capture, describe } = investigation();
  const q = await record("question", [], { scopes: [describe] });
  const [a] = present((await capture()).assertions);
  const checks = present(q.scopes)[0].missing.map((role) => ({
    target: q.id,
    role,
    status: "immaterial",
    reason: "Bound excludes all dates.",
  }));
  const f = await record("finding", [present(a.id)], {
    relation: "contradicts",
    checks,
  });
  const g = await record("finding", [present(a.id)], {
    relation: "context",
    checks: [
      {
        target: q.id,
        role: "baseline",
        status: "disputed",
        reason: "The records conflict.",
      },
    ],
  });
  assert.match(
    (
      await record("report", [present(f.id), present(g.id)], {
        classification: "Refuted",
      })
    ).error ?? "",
    /baseline/,
  );
});
test("the tool rejects a conclusive report citing only gaps and requires a classification", async () => {
  const { record } = investigation();
  const gap = await record("gap", []);
  assert.match(
    (await record("report", [present(gap.id)], { classification: "Supported" }))
      .error ?? "",
    /finding/,
  );
  assert.match(
    (await record("report", [present(gap.id)])).error ?? "",
    /classification/,
  );
});
test("a corrected scoped question cannot keep gating a new comparison or erase its historical answer", async () => {
  const { state, record, describe, capture } = investigation();
  const q = await record("question", [], { scopes: [describe] });
  revise(state, present(q.id), "outdated");
  assert.equal(state.events.find((e) => e.id === q.id)?.status, "outdated");
  assert.deepEqual(present(q.scopes)[0].roles, describe.roles);
  const a = present((await capture()).assertions)[0];
  const f = await record("finding", [present(a.id)], { relation: "supports" });
  assert.equal(
    (await record("report", [present(f.id)], { classification: "Supported" }))
      .type,
    "report",
  );
});

test("a later comparison withdraws a definitive verdict until its missing roles are checked", async () => {
  const { capture, record, state, describe } = investigation();
  const [a] = present((await capture()).assertions);
  const f = await record("finding", [present(a.id)], { relation: "supports" });
  const report = () =>
    record("report", [present(f.id)], { classification: "Supported" });
  await report();
  const saved = structuredClone(state);
  const q = await record("question", [], { scopes: [describe] });
  assert.match((await report()).error ?? "", /Unreviewed comparison/);
  assert.equal(completion(state.events), "incomplete");
  saved.events.push(present(state.events.find((e) => e.id === q.id)));
  saved.status = "done";
  assert.equal(restoreHistory(saved).status, "incomplete");
});
test("an unread image explains the gap and preserves its report across reload", async () => {
  const { state, record } = investigation();
  state.events[1].status = "failed";
  state.events.push({
    id: "e2",
    type: "gap",
    parent: "e1",
    title: "Image unread",
    at,
  });
  const report = await record("report", ["e2"], {
    classification: "Not Enough Evidence",
  });
  state.status = completion(state.events);
  assert.equal(state.status, "done");
  const saved = restoreHistory(structuredClone(state));
  assert.equal(partition(saved.events).verdict?.id, report.id);
  assert.equal(saved.status, "done");
});
test("a gap raised on a report survives supersession and can support the next verdict", async () => {
  const { state, capture, record } = investigation();
  const [a] = present((await capture()).assertions);
  const f = await record("finding", [present(a.id)], { relation: "supports" });
  const r = await record("report", [present(f.id)], {
    classification: "Supported",
  });
  const gap = await record("gap", [present(a.id)], {
    parent: r.id,
    role: "baseline",
    material: true,
  });
  assert.ok(
    partition(restoreHistory(structuredClone(state)).events).gaps.has(
      present(gap.id),
    ),
  );
  const next = await record("report", [present(gap.id)], {
    classification: "Not Enough Evidence",
  });
  assert.equal(next.type, "report");
  assert.equal(
    partition(restoreHistory(structuredClone(state)).events).verdict?.id,
    next.id,
  );
});
test("checking revenue alone cannot settle a second comparison about costs", async () => {
  const { state, capture, record, describe } = investigation();
  state.events[0].title += " Costs fell by 20%.";
  const q = await record("question", [], {
    scopes: [
      describe,
      {
        title: "Costs fell by 20%.",
        frame: "comparison",
        roles: { measure: "Costs", change: "20%" },
      },
    ],
  });
  const [a] = present((await capture()).assertions);
  const check = (scope: number | undefined) =>
    present(q.scopes)[0].missing.map((role) => ({
      target: q.id,
      role,
      scope,
      status: "immaterial",
      reason: scope === 0 ? "Revenue only" : "Costs only",
    }));
  const finding = (checks: ReturnType<typeof check>) =>
    record("finding", [present(a.id)], { relation: "supports", checks });
  const report = async (checks: ReturnType<typeof check>) =>
    record("report", [present((await finding(checks)).id)], {
      classification: "Supported",
    });
  assert.match((await report(check(0))).error ?? "", /Unreviewed comparison/);
  assert.ok((await finding(check(undefined))).error);
  assert.ok((await finding(check(2))).error);
  assert.equal((await report([...check(0), ...check(1)])).type, "report");
});
test("reading history derives the same verdict before and after restoration without mutating events", async () => {
  const { capture, record, describe, state } = investigation();
  const [a] = present((await capture()).assertions);
  const f = await record("finding", [present(a.id)], { relation: "supports" });
  await record("report", [present(f.id)], { classification: "Supported" });
  const snapshot = structuredClone(state.events);
  const question = await record("question", [], { scopes: [describe] });
  snapshot.push(present(state.events.find((e) => e.id === question.id)));
  assert.equal(partition(snapshot).verdict, undefined);
  assert.equal(snapshot.at(-2)?.status, undefined);
});
test("a stored check without a scope cannot validate a multi-scope verdict on reload", async () => {
  const { state, capture, record, describe } = investigation();
  const q = await record("question", [], { scopes: [describe] });
  const [a] = present((await capture()).assertions);
  const checks = present(q.scopes)[0].missing.map((role) => ({
    role,
    target: q.id,
    status: "immaterial",
    reason: "All periods checked.",
  }));
  const f = await record("finding", [present(a.id)], {
    relation: "supports",
    checks,
  });
  await record("report", [present(f.id)], { classification: "Supported" });
  state.status = "done";
  const question = present(state.events.find((e) => e.id === q.id));
  present(question.scopes).push({
    ...present(q.scopes)[0],
    title: "Another comparison",
  });
  assert.equal(restoreHistory(state).status, "incomplete");
  assert.equal(partition(state.events).verdict, undefined);
});
test("a failed source cannot silently hide an accepted comparison", async () => {
  const { record, state, describe } = investigation();
  state.events[1].status = "failed";
  const q = await record("question", [], { parent: "e1", scopes: [describe] });
  assert.ok(q.error);
  assert.equal(
    state.events.some((e) => e.type === "question"),
    false,
  );
  const gap = await record("gap", [], { parent: "e1" });
  assert.ok(partition(state.events).gaps.has(present(gap.id)));
});
test("a conversational comparison never becomes a verdict obligation on reload or later work", async () => {
  const { record, state, describe, capture } = investigation();
  const [a] = present((await capture()).assertions);
  const f = await record("finding", [present(a.id)], { relation: "supports" });
  const r = await record("report", [present(f.id)], {
    classification: "Supported",
  });
  const scope = {
    id: "comparison",
    type: "question" as const,
    title: "Later comparison",
    at,
    scopes: [
      {
        ...describe,
        missing: ["unit", "baseline", "comparisonPeriod", "coverage"],
      },
    ],
  };
  state.events.push(
    {
      id: "msg",
      type: "message",
      intent: "question",
      actor: "user",
      parent: "claim",
      title: "Later question",
      at,
    },
    { ...scope, parent: "msg" },
    {
      id: "chat-report",
      title: "Reply",
      at,
      links: [],
      type: "report",
      parent: "comparison",
      classification: "Not Enough Evidence",
    },
    {
      id: "answer",
      type: "note",
      parent: "msg",
      actor: "investigator",
      title: "Answer",
      at,
    },
  );
  state.status = "done";
  assert.equal(partition(state.events).verdict?.id, r.id);
  assert.equal(restoreHistory(state).status, "done");
  assert.equal(
    (await record("report", [present(f.id)], { classification: "Supported" }))
      .type,
    "report",
  );

  await record("question", [], { scopes: [describe] });
  assert.equal(restoreHistory(state).status, "incomplete");
  assert.equal(partition(state.events).verdict, undefined);
  assert.equal(completion(state.events), "incomplete");
});

test("correcting an earlier finding preserves an independent gap raised on its superseded report", async () => {
  const { capture, record, state } = investigation();
  const [a] = present((await capture()).assertions);
  const finding = () =>
    record("finding", [present(a.id)], { relation: "supports" });
  const first = await finding();
  const report = await record("report", [present(first.id)], {
    classification: "Supported",
  });
  const gap = await record("gap", [], { parent: report.id, material: true });
  await record("correction", [], { parent: first.id });
  const next = await record("report", [present((await finding()).id)], {
    classification: "Supported",
  });
  assert.match(next.error ?? "", /Unresolved material gap/);
  assert.ok(
    partition(restoreHistory(structuredClone(state)).events).gaps.has(
      present(gap.id),
    ),
  );
  revise(state, present(first.id), "stopped");
  assert.equal(state.events.find((e) => e.id === gap.id)?.status, "stopped");
});
