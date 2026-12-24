import { partition } from "../domain/history.js";
export const kinds = {
  claim: "Main claim",
  question: "Question",
  source: "Source",
  finding: "Finding",
  search: "Search",
  passage: "Evidence",
  observation: "Evidence",
  assertion: "Evidence",
  report: "Verdict",
};
const secondary = new Set(["note", "search", "lead", "instruction", "stop"]);
export const emptyTurn = (e) =>
  e.type === "note" &&
  e.actor === "investigator" &&
  e.title === "Investigator" &&
  !e.detail?.trim();
export const visible = (e) =>
  e.type !== "execution" &&
  (!secondary.has(e.type) ||
    (e.type === "lead" && !extractedLink(e)) ||
    ["interrupted", "failed"].includes(e.status));

function branches(events) {
  const result = new Map();
  for (const e of events)
    result.set(
      e.id,
      e.type === "question" ? e.id : (result.get(e.parent) ?? events[0].id),
    );
  return result;
}
export function thread(events, id) {
  return branches(events).get(id);
}
export const extractedLink = (e) => e?.type === "lead" && e.actor === "reader";
export const openLead = (e) =>
  e.type === "lead" && e.status === "open" && !extractedLink(e);
export function sourceLink(value, local = false) {
  if (typeof value !== "string") return null;
  try {
    if (local)
      return value.startsWith("/") &&
        new URL(value, "http://local").origin === "http://local"
        ? value
        : null;
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}
export function cardSemantics(e) {
  return {
    verdict: e.type === "report" ? e.classification : undefined,
    stance: e.relation === "context" ? "contextualizes" : e.relation,
    kind: kinds[e.type] ?? "Action",
    inactive: ["outdated", "stopped"].includes(e.status) ? e.status : undefined,
  };
}
export function projectGraph(
  events,
  expanded,
  selected,
  view = partition(events),
) {
  const { conversation, verdict } = view;
  const nested = new Set(
    events
      .filter(
        (e) =>
          e.type === "assertion" && !["outdated", "stopped"].includes(e.status),
      )
      .flatMap((e) => e.links ?? []),
  );
  const followed = new Set(events.map((e) => e.parent));
  const branch = branches(events),
    nearest = new Map();
  const records = Object.create(null);

  for (const e of events) {
    const parent =
      nearest.get(e.parent) ?? (e === events[0] ? undefined : events[0].id);
    if (
      parent &&
      (conversation.has(e.id) ||
        (e.type === "report" && e !== verdict) ||
        (e.type === "observation" &&
          nested.has(e.id) &&
          e.id !== selected &&
          !expanded.has(branch.get(e.id))) ||
        e.type === "execution" ||
        (extractedLink(e) &&
          e.id !== selected &&
          !followed.has(e.id) &&
          e.status !== "pursued") ||
        emptyTurn(e) ||
        (!visible(e) && !expanded.has(branch.get(e.id))))
    ) {
      nearest.set(e.id, parent);
      continue;
    }
    nearest.set(e.id, e.id);
    records[e.id] = {
      parent:
        e.type === "report"
          ? events[0].id
          : (e.type === "finding" && e.links?.find((id) => records[id])) ||
            parent,
      ...cardSemantics(e),
    };
  }
  return { records, nearest };
}

export function thumbnail(events) {
  const { records: cards } = projectGraph(events, new Set());
  const indexes = new Map(Object.keys(cards).map((id, i) => [id, i]));
  return Object.values(cards).map((c) => [
    indexes.get(c.parent) ?? -1,
    c.kind,
    c.inactive ? null : (c.verdict ?? c.stance ?? null),
  ]);
}

export function originalLink(caseId, sourceId) {
  return "/api/cases/" + caseId + "/original/" + sourceId;
}
