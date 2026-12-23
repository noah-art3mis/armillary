import { inactiveDecisions } from "./findings.js";
import { submittedSource } from "./submission.js";
import { decisionSchema, trace, describe, routes } from "./decisions.js";
import { z } from "zod";
import {
  reportSchema,
  language,
  url,
  needsRevision,
  validateReport,
  findingStance,
} from "./report.js";

const timed = z.object({ at: z.iso.datetime() });
const event = z.discriminatedUnion("type", [
  decisionSchema.extend({ type: z.literal("skill"), at: z.iso.datetime() }),
  timed.extend({ type: z.literal("claim"), text: z.string().nonempty() }),
  timed.extend({
    type: z.literal("web"),
    text: z.string(),
    search: z.boolean(),
    action: z.record(z.string(), z.json()).optional(),
  }),
  timed.extend({
    type: z.literal("working"),
    reportTarget: z.string().optional(),
    targets: z.array(z.string()).optional(),
    finding: z
      .discriminatedUnion("action", [
        z.object({
          action: z.literal("refine_claim"),
          id: z.string(),
          parent: z.string(),
          proposition: z.string(),
          reason: z.string(),
          passage: z.string(),
        }),
        z.object({
          action: z.literal("assess"),
          id: z.string(),
          claim: z.string(),
          reason: z.string(),
          relation: z.string(),
          premises: z.array(z.string()),
        }),
        z.object({
          action: z.literal("set_finding"),
          id: z.string(),
          target: z.string(),
          state: z.enum(["dead_end", "superseded", "active"]),
          reason: z.string(),
          replacement: z.string().optional(),
        }),
      ])
      .optional(),
    threadChange: z
      .object({
        thread: z.string(),
        state: z.enum(["closed", "open"]),
        reason: z.string(),
      })
      .optional(),
    citation: z.object({ from: z.string(), to: z.string() }).optional(),
  }),
  ...["start", "report", "failed"].map((type) =>
    timed.extend({ type: z.literal(type) }),
  ),
]);
const payload = z.object({
  circulation: z
    .object({
      by: z.iso.date(),
      description: z.string().trim().nonempty(),
      url,
    })
    .optional(),
  plan: z.object({
    submittedText: z.string().optional(),
    source: submittedSource.optional(),
    model: z.string(),
    language: language.optional(),
    effort: z
      .string()
      .regex(/^[a-z]+$/)
      .optional(),
    strategy: z.string(),
    evidence: z.literal("live-web"),
  }),
  events: z.array(event),
  report: reportSchema.nullable(),
  metrics: z
    .object({
      status: z.enum(["completed", "failed"]),
      needsRevision: z.boolean().optional(),
      toolCalls: z.number().int().nonnegative(),
    })
    .catchall(z.json()),
});
export function graphData(events, report) {
  const nodes = [],
    edges = [];
  function add(id, type, text, parent, relation) {
    nodes.push({ id, type, text });
    if (parent) edges.push({ from: parent, to: id, type: relation });
  }
  add("claim", "claim", events[0].text);
  events
    .filter((e) => e.type === "web")
    .forEach((e, i) =>
      add(
        "web-" + i,
        e.search ? "search" : "web",
        e.text,
        "claim",
        "investigates",
      ),
    );
  const pages = new Map();
  const passages = new Map();
  let pageIndex = 0;
  for (const event of events) {
    if (event.type === "working" && event.citation) {
      const from = passages.get(event.citation.from),
        to = passages.get(event.citation.to);
      if (from && to) edges.push({ from, to, type: "cites" });
    }
    if (event.type !== "web") continue;
    const id = "web-" + pageIndex++;
    const action = event.action;
    if (action?.type === "passage") {
      passages.set(action.id, id);
      const from = passages.get(action.parent);
      if (from) edges.push({ from, to: id, type: "led_to" });
    }
    if (action?.type === "follow_link" && pages.has(action.parent))
      edges.push({ from: pages.get(action.parent), to: id, type: "cites" });
    if (
      ["read_document", "follow_link"].includes(action?.type) &&
      action.url &&
      !action.failed &&
      !pages.has(action.url)
    )
      pages.set(action.url, id);
  }
  const checks = new Set(
    events
      .filter((e) => e.type === "skill" && e.event === "fact_check")
      .map((e) => e.trigger),
  );
  const documents = new Map(),
    threads = new Map(),
    prior = new Map();
  let current,
    webIndex = 0;
  for (const [i, e] of events.entries()) {
    if (e.type === "web") {
      if (current)
        edges.push({ from: current, to: "web-" + webIndex, type: "uses" });
      webIndex++;
    }
    if (e.type !== "skill") continue;
    if (!threads.has(e.thread)) {
      const id = "thread-" + i;
      threads.set(e.thread, id);
      add(id, "thread", e.thread, "claim", "investigates");
    }
    if (e.trigger !== "claim" && !documents.has(e.trigger)) {
      const id = "document-" + i;
      documents.set(e.trigger, id);
      add(
        id,
        checks.has(e.trigger) ? "fact_check" : "document",
        e.trigger,
        "claim",
        "references",
      );
      nodes.at(-1).url = e.trigger;
    }
    if (e.citedBy)
      edges.push({
        from: documents.get(e.citedBy),
        to: documents.get(e.trigger),
        type: "cites",
      });
    const id = "decision-" + i;
    current = routes[e.event] ? id : null;
    if (prior.has(e.thread))
      edges.push({ from: prior.get(e.thread), to: id, type: "next" });
    prior.set(e.thread, id);
    add(id, "skill", describe(e), threads.get(e.thread), "decision");
    edges.push({
      from: documents.get(e.trigger) ?? "claim",
      to: id,
      type: "triggers",
    });
  }
  // Rebuild only from events up to the playback cursor.
  const inactive = inactiveDecisions(events.flatMap((e) => e.finding ?? []));
  const parts = new Map();
  for (const [index, { finding }] of events.entries()) {
    if (!finding || finding.action === "set_finding") continue;
    const retired = inactive.get(finding.id);
    const part = finding.action === "refine_claim";
    // Once reported, the report supplies the current finding cards.
    if (!part && report && !retired) continue;
    const id = "finding-" + index;
    const parent = parts.get(finding.parent ?? finding.claim) ?? "claim";
    add(
      id,
      part ? "refinement" : "assessment",
      finding.proposition ?? finding.reason,
      parent,
      part ? "refines" : "assesses",
    );
    if (!part && !retired)
      nodes.at(-1).premises = finding.premises
        .map((id) => passages.get(id))
        .filter(Boolean);
    if (retired)
      nodes.at(-1).inactive = { state: retired.state, reason: retired.reason };
    if (part) parts.set(finding.id, id);
  }
  const targets = events.findLast((e) => e.targets)?.targets;
  report?.facts.forEach((f, i) => {
    const id = "fact-" + i;
    add(id, "fact", f.text, parts.get(targets?.[i]) ?? "claim", "addresses");
    if (f.relation) edges.at(-1).stance = findingStance(f);
    f.citations.forEach((c, j) => {
      add("citation-" + i + "-" + j, "citation", c.quote, id, "cites");
      nodes.at(-1).url = c.url;
      if (documents.has(c.url))
        edges.push({
          from: documents.get(c.url),
          to: "citation-" + i + "-" + j,
          type: "quoted_in",
        });
    });
  });
  const byId = new Map(nodes.map((n) => [n.id, n]));
  function tag(id, skill) {
    if (!skill) return;
    const node = byId.get(id);
    node.skills ??= [];
    if (!node.skills.includes(skill)) node.skills.push(skill);
  }
  let skill,
    web = 0;
  for (const [i, e] of events.entries()) {
    if (e.type === "web") tag("web-" + web++, skill);
    if (e.type !== "skill") continue;
    skill = routes[e.event];
    tag("decision-" + i, skill);
    tag(threads.get(e.thread), skill);
    tag(documents.get(e.trigger) ?? "claim", skill);
  }
  if (
    report &&
    events.some((e) => e.type === "skill" && e.event === "finish")
  ) {
    for (const n of nodes) {
      if (n.type === "fact" || n.type === "citation") tag(n.id, "report");
      if (n.type === "citation" && documents.has(n.url))
        for (const name of byId.get(documents.get(n.url)).skills ?? [])
          tag(n.id, name);
    }
  }
  return { nodes, edges };
}
export function archive(input) {
  const { plan, events, report, metrics, circulation } = payload.parse(input);
  const completed = metrics.status === "completed";
  if (
    events[0]?.type !== "claim" ||
    events[1]?.type !== "start" ||
    events.at(-1)?.type !== (completed ? "report" : "failed") ||
    !!report !== completed ||
    events
      .slice(2, -1)
      .some((e) => !["working", "web", "skill"].includes(e.type)) ||
    events.some(
      (e, i) => i && Date.parse(e.at) < Date.parse(events[i - 1].at),
    ) ||
    events.filter((e) => e.type === "web").length !== metrics.toolCalls ||
    (report && metrics.needsRevision !== needsRevision(report))
  )
    throw Error("Inconsistent investigation");
  const { activations, finished } = trace(events);
  if (completed && !finished) throw Error("Incomplete skill trace");
  metrics.activations = activations;
  const target = events.findLast((e) => e.targets)?.reportTarget;
  const scoped =
    plan.strategy === "agent" && target
      ? events.find(
          (e) =>
            e.finding?.action === "refine_claim" && e.finding.id === target,
        )?.finding
      : undefined;
  if (report)
    validateReport(
      report,
      scoped?.proposition ?? events[0].text,
      metrics.toolCalls,
      plan.strategy === "agent",
    );
  return {
    format: "armillary",
    version: 1,
    ...(circulation ? { circulation } : {}),
    plan,
    events,
    graph: graphData(events, report),
    report,
    metrics,
  };
}
export function loadArchive(input) {
  if (input?.format !== "armillary" || input.version !== 1)
    throw Error("Unknown format");
  const data = archive(input);
  for (const key of ["nodes", "edges"]) {
    const saved = input.graph?.[key];
    const expected = data.graph[key];
    if (
      !Array.isArray(saved) ||
      saved.length !== expected.length ||
      expected.some((r, i) =>
        Object.keys(r).some(
          (k) => JSON.stringify(r[k]) !== JSON.stringify(saved[i]?.[k]),
        ),
      )
    )
      throw Error("Inconsistent graph");
  }
  return data;
}
export function timeline(data) {
  return data.events.map((e) =>
    e.type === "report"
      ? { ...e, report: data.report, needsRevision: data.metrics.needsRevision }
      : e,
  );
}
