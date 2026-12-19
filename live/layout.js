import { url as safeUrl } from "./report.js";
import { trace } from "./decisions.js";
const kinds = {
  claim: "Source",
  thread: "Question",
  document: "Evidence",
  fact_check: "Fact-check",
  skill: "Action",
  fact: "Finding",
  citation: "Evidence",
  search: "Search",
  web: "Evidence",
};
function describePage(url, event, purpose) {
  const page = new URL(url);
  const title = event.action?.title;
  if (typeof title === "string" && title.trim() && title !== url) return title;
  if (purpose) return purpose;
  const slug = page.pathname.split("/").filter(Boolean).at(-1);
  if (slug?.includes("-")) {
    try {
      return decodeURIComponent(slug).replaceAll("-", " ");
    } catch {}
  }
  return page.hostname;
}
export function presentation({ nodes, edges }, history, report) {
  const records = {},
    links = new Map(),
    parents = new Map();
  const outcomes = new Map(
    trace(history).activations.map((a) => [a.index, a.outcome]),
  );
  const web = history.filter((e) => e.type === "web");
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
      type === "uses" ||
      (type === "cites" &&
        (to.startsWith("citation-") ||
          Number(from.split("-")[1]) < Number(to.split("-")[1]))) ||
      (type === "triggers" && from !== "claim")
    )
      parents.set(to, edge);
  }

  const purposes = new Map();
  for (const event of history)
    if (event.type === "skill" && !purposes.has(event.trigger))
      purposes.set(event.trigger, event.reason);
  for (const [i, n] of nodes.entries()) {
    const index = Number(n.id.split("-")[1]);
    const step = history[index];
    const event = ["skill", "thread", "document", "fact_check"].includes(n.type)
      ? step
      : n.type === "web" || n.type === "search"
        ? web[index]
        : n.type === "claim"
          ? history[0]
          : history.at(-1);
    const fact = n.type === "fact" ? report.facts[index] : null;
    const assessment = n.type === "citation" ? report.facts[index] : fact;
    const stance =
      assessment &&
      (assessment.status !== "checked" || !assessment.citations.length
        ? "insufficient"
        : assessment.relation);
    const parent = parents.get(n.id);
    const candidate = event.action?.url ?? n.text;
    const url =
      n.url ??
      (n.type === "web" &&
      typeof candidate === "string" &&
      URL.canParse(candidate)
        ? safeUrl.safeParse(candidate).data
        : undefined);
    const page =
      url && n.type !== "citation"
        ? describePage(url, event, purposes.get(url))
        : null;
    const label =
      page ??
      (url
        ? new URL(url).hostname
        : n.type === "skill"
          ? step.thread
          : (fact?.status ?? kinds[n.type]));
    const summary =
      n.type === "skill"
        ? step.decision + " · " + step.reason
        : page || n.text || kinds[n.type];
    records[n.id] = {
      code: String(i + 1).padStart(2, "0"),
      kind: kinds[n.type],
      stance: stance ?? undefined,
      verdict: n.type === "claim" ? report?.verdict : undefined,
      label,
      summary,
      detail: page ? new URL(url).hostname : summary,
      note:
        n.type === "skill"
          ? (outcomes.get(index) ?? undefined)
          : fact?.challenge,
      url,
      skills: n.skills,
      date: event.at.slice(11, 19) + " UTC",
      place: "",
      parent: parent?.from,
      edge: parent?.type === "cites" ? "cites" : "",
      links: [...(links.get(n.id) ?? [])],
    };
  }
  return { records };
}
