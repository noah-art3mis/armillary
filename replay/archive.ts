import { inactiveDecisions } from "./findings.ts";
import { submittedSource } from "./submission.ts";
import { decisionSchema, trace, describe, routes } from "./decisions.ts";
import { z } from "zod";
import type { Report } from "./report.ts";
import {
  reportSchema,
  language,
  url,
  needsRevision,
  validateReport,
  findingStance,
} from "./report.ts";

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
  timed.extend({ type: z.literal("start") }),
  timed.extend({ type: z.literal("report") }),
  timed.extend({ type: z.literal("failed") }),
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
export type ReplayEvent = z.infer<typeof event>;
export type WorkingEvent = Extract<ReplayEvent, { type: "working" }>;
export type Finding = NonNullable<WorkingEvent["finding"]>;
type WebValue = NonNullable<
  Extract<ReplayEvent, { type: "web" }>["action"]
>[string];

type NodeKind =
  | "claim"
  | "search"
  | "web"
  | "thread"
  | "document"
  | "fact_check"
  | "skill"
  | "refinement"
  | "assessment"
  | "fact"
  | "citation";
type ReplayNode = {
  id: string;
  type: NodeKind;
  text: string;
  url?: string;
  premises?: string[];
  inactive?: Pick<
    Extract<Finding, { action: "set_finding" }>,
    "state" | "reason"
  >;
  skills?: string[];
};
export type ReplayEdge = {
  from: string;
  to: string;
  type:
    | "investigates"
    | "cites"
    | "led_to"
    | "uses"
    | "references"
    | "next"
    | "decision"
    | "triggers"
    | "refines"
    | "assesses"
    | "addresses"
    | "quoted_in";
  stance?: ReturnType<typeof findingStance>;
};

export function graphData(
  events: readonly ReplayEvent[],
  report?: Report | null,
) {
  const nodes: ReplayNode[] = [];
  const edges: ReplayEdge[] = [];
  function add(
    id: string,
    type: NodeKind,
    text: string,
    parent?: string,
    relation?: ReplayEdge["type"],
  ) {
    const node: ReplayNode = { id, type, text };
    nodes.push(node);
    if (parent && relation)
      edges.push({ from: parent, to: id, type: relation });
    return node;
  }
  const claim = events[0];
  if (claim?.type !== "claim") throw Error("Missing original claim");
  add("claim", "claim", claim.text);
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
  const pages = new Map<WebValue | undefined, string>();
  const passages = new Map<WebValue | undefined, string>();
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
    if (action?.type === "follow_link") {
      const from = pages.get(action.parent);
      if (from) edges.push({ from, to: id, type: "cites" });
    }
    if (
      (action?.type === "read_document" || action?.type === "follow_link") &&
      action.url &&
      !action.failed &&
      !pages.has(action.url)
    )
      pages.set(action.url, id);
  }
  const checks = new Set(
    events
      .filter((e) => e.type === "skill")
      .filter((e) => e.event === "fact_check")
      .map((e) => e.trigger),
  );
  const documents = new Map<string, string>();
  const threads = new Map<string, string>();
  const prior = new Map<string, string>();
  let current: string | null = null;
  let webIndex = 0;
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
      const node = add(
        id,
        checks.has(e.trigger) ? "fact_check" : "document",
        e.trigger,
        "claim",
        "references",
      );
      node.url = e.trigger;
    }
    if (e.citedBy)
      edges.push({
        from: documents.get(e.citedBy)!,
        to: documents.get(e.trigger)!,
        type: "cites",
      });
    const id = "decision-" + i;
    current = routes[e.event] ? id : null;
    const previous = prior.get(e.thread);
    if (previous) edges.push({ from: previous, to: id, type: "next" });
    prior.set(e.thread, id);
    add(id, "skill", describe(e), threads.get(e.thread), "decision");
    edges.push({
      from: documents.get(e.trigger) ?? "claim",
      to: id,
      type: "triggers",
    });
  }
  // Rebuild only from events up to the playback cursor.
  const working = events.filter((e) => e.type === "working");
  const inactive = inactiveDecisions(working.flatMap((e) => e.finding ?? []));
  const parts = new Map<string | undefined, string>();
  for (const [index, e] of events.entries()) {
    if (e.type !== "working") continue;
    const { finding } = e;
    if (!finding || finding.action === "set_finding") continue;
    const retired = inactive.get(finding.id);
    const part = finding.action === "refine_claim";
    // Once reported, the report supplies the current finding cards.
    if (!part && report && !retired) continue;
    const id = "finding-" + index;
    const parent = parts.get(part ? finding.parent : finding.claim) ?? "claim";
    const node = add(
      id,
      part ? "refinement" : "assessment",
      part ? finding.proposition : finding.reason,
      parent,
      part ? "refines" : "assesses",
    );
    if (!part && !retired)
      node.premises = finding.premises
        .map((id) => passages.get(id))
        .filter((id) => id !== undefined);
    if (retired)
      node.inactive = { state: retired.state, reason: retired.reason };
    if (part) parts.set(finding.id, id);
  }
  const targets = working.findLast((e) => e.targets)?.targets;
  report?.facts.forEach((f, i) => {
    const id = "fact-" + i;
    add(id, "fact", f.text, parts.get(targets?.[i]) ?? "claim", "addresses");
    if (f.relation) edges[edges.length - 1].stance = findingStance(f);
    f.citations.forEach((c, j) => {
      const node = add(
        "citation-" + i + "-" + j,
        "citation",
        c.quote,
        id,
        "cites",
      );
      node.url = c.url;
      const from = documents.get(c.url);
      if (from)
        edges.push({
          from,
          to: "citation-" + i + "-" + j,
          type: "quoted_in",
        });
    });
  });
  const byId = new Map(nodes.map((n) => [n.id, n]));
  function tag(id: string, skill: string | null) {
    if (!skill) return;
    const node = byId.get(id)!;
    node.skills ??= [];
    if (!node.skills.includes(skill)) node.skills.push(skill);
  }
  let skill: string | null = null;
  let web = 0;
  for (const [i, e] of events.entries()) {
    if (e.type === "web") tag("web-" + web++, skill);
    if (e.type !== "skill") continue;
    skill = routes[e.event];
    tag("decision-" + i, skill);
    tag(threads.get(e.thread)!, skill);
    tag(documents.get(e.trigger) ?? "claim", skill);
  }
  if (
    report &&
    events.some((e) => e.type === "skill" && e.event === "finish")
  ) {
    for (const n of nodes) {
      if (n.type === "fact" || n.type === "citation") tag(n.id, "report");
      const source = n.url && documents.get(n.url);
      if (n.type === "citation" && source)
        for (const name of byId.get(source)?.skills ?? []) tag(n.id, name);
    }
  }
  return { nodes, edges };
}
export function archive(input: unknown) {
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
  const working = events.filter((e) => e.type === "working");
  const target = working.findLast((e) => e.targets)?.reportTarget;
  const scoped =
    plan.strategy === "agent" && target
      ? working
          .flatMap((e) => e.finding ?? [])
          .filter((finding) => finding.action === "refine_claim")
          .find((finding) => finding.id === target)
      : undefined;
  if (report)
    validateReport(
      report,
      scoped?.proposition ?? events[0].text,
      metrics.toolCalls,
      plan.strategy === "agent",
    );
  const savedMetrics: typeof metrics & { activations: typeof activations } = {
    ...metrics,
    activations,
  };
  return {
    format: "armillary" as const,
    version: 1 as const,
    ...(circulation ? { circulation } : {}),
    plan,
    events: events as [
      Extract<ReplayEvent, { type: "claim" }>,
      ...ReplayEvent[],
    ],
    graph: graphData(events, report),
    report,
    metrics: savedMetrics,
  };
}

export type Archive = ReturnType<typeof archive>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isReplayArchive(
  input: unknown,
): input is Record<string, unknown> {
  return isRecord(input) && input.format === "armillary" && input.version === 1;
}

export function loadArchive(input: unknown) {
  if (!isReplayArchive(input)) throw Error("Unknown format");
  const data = archive(input);
  for (const key of ["nodes", "edges"] as const) {
    const saved: unknown = isRecord(input.graph) ? input.graph[key] : undefined;
    const expected = data.graph[key];
    if (
      !Array.isArray(saved) ||
      saved.length !== expected.length ||
      expected.some((r, i) => {
        const row: unknown = saved[i];
        return Object.entries(r).some(
          ([key, value]: [string, unknown]) =>
            JSON.stringify(value) !==
            JSON.stringify(isRecord(row) ? row[key] : undefined),
        );
      })
    )
      throw Error("Inconsistent graph");
  }
  return data;
}
export function timeline(data: Archive) {
  return data.events.map((e) =>
    e.type === "report"
      ? { ...e, report: data.report, needsRevision: data.metrics.needsRevision }
      : e,
  );
}

export type TimelineEvent = ReturnType<typeof timeline>[number];
