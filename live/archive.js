import { z } from "zod";
import { reportSchema, url, needsRevision, validateReport } from "./report.js";

const timed = z.object({ at: z.iso.datetime() });
const event = z.discriminatedUnion("type", [
  timed.extend({ type: z.literal("claim"), text: z.string().nonempty() }),
  timed.extend({
    type: z.literal("web"),
    text: z.string(),
    search: z.boolean(),
    action: z.record(z.string(), z.json()).optional(),
  }),
  ...["start", "working", "report", "failed"].map((type) =>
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
    model: z.string(),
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
function graph(events, report) {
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
  report?.facts.forEach((f, i) => {
    const id = "fact-" + i;
    add(id, "fact", f.text, "claim", "addresses");
    f.citations.forEach((c, j) => {
      add("citation-" + i + "-" + j, "citation", c.quote, id, "cites");
      nodes.at(-1).url = c.url;
    });
  });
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
    events.slice(2, -1).some((e) => e.type !== "working" && e.type !== "web") ||
    events.some(
      (e, i) => i && Date.parse(e.at) < Date.parse(events[i - 1].at),
    ) ||
    events.filter((e) => e.type === "web").length !== metrics.toolCalls ||
    (report && metrics.needsRevision !== needsRevision(report))
  )
    throw Error("Inconsistent investigation");
  if (report) validateReport(report, events[0].text, metrics.toolCalls);
  return {
    format: "armillary",
    version: 1,
    ...(circulation ? { circulation } : {}),
    plan,
    events,
    graph: graph(events, report),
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
        Object.keys(r).some((k) => r[k] !== saved[i]?.[k]),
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
