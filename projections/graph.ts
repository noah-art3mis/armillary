import type {
  InvestigationEvent as Event,
  EventKind,
} from "../domain/events.ts";
import { investigatorUpdate } from "../domain/conversation.ts";
import { partition } from "../domain/history.ts";
export const kinds: Partial<Record<EventKind, string>> = {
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
export const emptyTurn = (e: Event) =>
  investigatorUpdate(e) && !e.detail?.trim();
export const visible = (e: Event) =>
  e.type !== "execution" &&
  (!secondary.has(e.type) ||
    (e.type === "lead" && !extractedLink(e)) ||
    ["interrupted", "failed"].includes(e.status ?? ""));

function branches(events: Event[]) {
  const result = new Map<string | undefined, string>();
  for (const e of events)
    result.set(
      e.id,
      e.type === "question" ? e.id : (result.get(e.parent) ?? events[0].id),
    );
  return result;
}
export function thread(events: Event[], id: string) {
  return branches(events).get(id);
}
export const extractedLink = (e: Event) =>
  e?.type === "lead" && e.actor === "reader";
export const openLead = (e: Event) =>
  e.type === "lead" && e.status === "open" && !extractedLink(e);
export function sourceLink(value: unknown, local = false) {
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
export function cardSemantics(e: Event) {
  return {
    verdict: e.type === "report" ? e.classification : undefined,
    stance: e.relation === "context" ? "contextualizes" : e.relation,
    kind: kinds[e.type] ?? "Action",
    inactive: ["outdated", "stopped"].includes(e.status ?? "")
      ? e.status
      : undefined,
  };
}
export function projectGraph(
  events: Event[],
  expanded: ReadonlySet<string>,
  selected?: string,
  view = partition(events),
) {
  const { conversation, current, verdict } = view;
  const nested = new Set(
    current.filter((e) => e.type === "assertion").flatMap((e) => e.links ?? []),
  );
  const followed = new Set(events.map((e) => e.parent));
  const branch = branches(events),
    nearest = new Map<string | undefined, string>();
  const records: Record<
    string,
    {
      parent?: string;
      verdict?: string;
      stance?: string;
      kind: string;
      inactive?: string;
    }
  > = Object.create(null);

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
          !expanded.has(branch.get(e.id)!)) ||
        e.type === "execution" ||
        (extractedLink(e) &&
          e.id !== selected &&
          !followed.has(e.id) &&
          e.status !== "pursued") ||
        investigatorUpdate(e) ||
        (!visible(e) && !expanded.has(branch.get(e.id)!)))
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

export function thumbnail(events: Event[]) {
  const { records: cards } = projectGraph(events, new Set());
  const indexes = new Map(Object.keys(cards).map((id, i) => [id, i]));
  return Object.values(cards).map((c) => [
    indexes.get(c.parent!) ?? -1,
    c.kind,
    c.inactive ? null : (c.verdict ?? c.stance ?? null),
  ]);
}

export function originalLink(caseId: string, sourceId: string) {
  return "/api/cases/" + caseId + "/original/" + sourceId;
}
