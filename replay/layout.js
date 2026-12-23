import { reader } from "../prototype/reader.js";
import { intention } from "./step-text.js";
import { publisher, threadNames } from "./threads.js";
import { url as safeUrl, findingStance } from "./report.js";
import { trace, routes } from "./decisions.js";
const kinds = {
  claim: "Source",
  thread: "Thread",
  document: "Evidence",
  fact_check: "Fact-check",
  skill: "Action",
  fact: "Finding",
  assessment: "Finding",
  refinement: "Subclaim",
  citation: "Evidence",
  search: "Search",
  web: "Evidence",
};
function describePage(url, event) {
  const page = new URL(url);
  const title = event.action?.title;
  if (typeof title === "string" && title.trim() && title !== url) return title;

  const name = publisher(url);
  for (const part of page.pathname.split("/").reverse()) {
    try {
      const slug = decodeURIComponent(part).replace(/\.html?$/i, "");
      if (
        !slug.includes("-") ||
        /^[0-9a-f-]+(?:_story)?$/i.test(slug) ||
        !/[\p{L}]/u.test(slug)
      )
        continue;
      return name + " · " + slug.replaceAll("-", " ");
    } catch {}
  }
  return name;
}
export function presentation(
  { nodes, edges },
  history,
  report,
  locale = reader(report),
) {
  const { t } = locale;
  const records = {},
    links = new Map(),
    parents = new Map();
  const outcomes = new Map(
    trace(history).activations.map((a) => [a.index, a.outcome]),
  );

  const web = [],
    sourceThreads = new Map(),
    threadAt = [];
  let active;
  for (const [order, event] of history.entries()) {
    if (event.type === "skill") {
      active = event.thread;
      if (!sourceThreads.has(event.trigger))
        sourceThreads.set(event.trigger, active);
    }
    threadAt.push(active);
    if (event.type === "web") web.push(order);
  }
  const main = sourceThreads.get("claim");
  const findingThreads = report?.facts.map(
    (f) =>
      f.citations.map((c) => sourceThreads.get(c.url)).find(Boolean) ?? main,
  );
  const chronology = [];
  const names = threadNames(history, locale);
  for (const edge of edges) {
    const { from, to, type } = edge;
    for (const [a, b] of [
      [from, to],
      [to, from],
    ]) {
      if (!links.has(a)) links.set(a, new Set());
      links.get(a).add(b);
    }
    if (
      !parents.has(to) ||
      (type === "uses" && parents.get(to)?.type !== "cites") ||
      (type === "cites" &&
        (to.startsWith("citation-") ||
          Number(from.split("-")[1]) < Number(to.split("-")[1]))) ||
      (type === "triggers" && from !== "claim")
    )
      parents.set(to, edge);
  }

  const target = history.findLast((e) => e.targets)?.reportTarget;
  const scopedIndex = target
    ? history.findIndex(
        (e) => e.finding?.action === "refine_claim" && e.finding.id === target,
      )
    : -1;
  const verdictId = scopedIndex < 0 ? "claim" : "finding-" + scopedIndex;
  for (const n of nodes) {
    const index = Number(n.id.split("-")[1]);
    const step = history[index];
    const finding = n.type === "fact" || n.type === "citation";
    const order = finding
      ? history.length - 1
      : n.type === "claim"
        ? 0
        : n.type === "web" || n.type === "search"
          ? web[index]
          : index;
    const event = history[order];
    const thread = finding ? findingThreads[index] : threadAt[order];
    chronology.push({ order, id: n.id });
    const purpose = n.type === "thread" ? names.get(step.thread) : null;
    const fact = n.type === "fact" ? report.facts[index] : null;
    const assessment = n.type === "citation" ? report.facts[index] : fact;
    const stance = assessment
      ? findingStance(assessment)
      : n.type === "assessment"
        ? event.finding.relation
        : undefined;
    const parent = parents.get(n.id);
    const candidate = event.action?.url ?? n.text;
    const url =
      n.url ??
      (n.type === "web" &&
      typeof candidate === "string" &&
      URL.canParse(candidate)
        ? safeUrl.safeParse(candidate).data
        : undefined);
    const page = url && n.type !== "citation" ? describePage(url, event) : null;
    const rawLabel =
      purpose ??
      page ??
      (url
        ? new URL(url).hostname
        : n.type === "skill"
          ? (routes[step.event] ?? step.decision)
          : (fact?.status ?? kinds[n.type]));
    const label = t(rawLabel);
    const summary =
      n.type === "skill"
        ? ["en", "pt"].includes(locale.code)
          ? t(step.decision) +
            " · " +
            (step.event === "media" && step.decision === "open"
              ? names.get(thread)
              : intention(step, t))
          : step.reason
        : purpose || page || n.text || t(kinds[n.type]);
    records[n.id] = {
      thread,
      premises: n.premises,
      inactive:
        n.inactive &&
        t(n.inactive.state === "dead_end" ? "Dead end" : "Superseded"),
      kind: kinds[n.type],
      kindName: t(kinds[n.type]),
      review: fact
        ? t(fact.status === "checked" ? "Reviewed by the agent" : fact.status)
        : undefined,
      capture: event.action?.sha256
        ? [t("Document saved"), event.action.at, event.action.sha256].join(
            " · ",
          )
        : event.action?.failed
          ? t("Download failed")
          : null,
      assessment: t(n.id === verdictId ? report?.verdict : stance),
      stance: stance ?? undefined,
      verdict: n.id === verdictId ? report?.verdict : undefined,
      label,
      summary,
      detail: event.action?.quote ?? page ?? summary,
      note:
        n.type === "skill"
          ? (outcomes.get(index) ?? undefined)
          : (n.inactive?.reason ?? fact?.challenge),
      url,
      skills: n.skills?.map(t),
      date: event.at.slice(11, 19) + " UTC",
      place: "",
      parent: parent?.from,
      edge: parent?.type === "cites" ? "cites" : "",
      links: [...(links.get(n.id) ?? [])],
    };
  }
  chronology.sort((a, b) => a.order - b.order);
  return {
    records: Object.fromEntries(
      chronology.map(({ id }, i) => [
        id,
        { ...records[id], code: String(i + 1).padStart(2, "0") },
      ]),
    ),
  };
}
