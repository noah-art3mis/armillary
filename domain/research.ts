import type {
  Investigation,
  InvestigationEvent as Event,
  EventInput,
  Document,
  SearchResult,
} from "./events.ts";
export type Work =
  | { kind: "copy"; caseId: string; sourceId: string }
  | { kind: "search"; query: string }
  | { kind: "read"; url: string };
type Results = {
  results: SearchResult[];
  cost: number;
  excludedByDate?: number;
};
import { inactive } from "./investigation.ts";

export function planResearch(
  name: "prior" | "search" | "read",
  args: {
    parent: string;
    purpose: string;
    query?: string;
    url?: string;
    sourceId?: string;
    caseId?: string;
  },
  cases: { id: string }[] | undefined,
  prices: { search: number },
): { estimate?: number; work?: Work; event: EventInput<"note" | "search"> } {
  const { parent, purpose, query, url, sourceId, caseId } = args;
  if (name === "prior") {
    const work =
      sourceId && caseId
        ? { kind: "copy" as const, caseId, sourceId }
        : undefined;
    return {
      work,
      event: {
        type: "note",
        title: "Earlier investigations",
        detail: purpose,
        parent,
        query,
        cases: cases!.map((c) => c.id),
        ...(work && { status: "pending" }),
      },
    };
  }
  const search = name === "search";
  const estimate = search ? prices.search : 0;
  return {
    estimate,
    work: search
      ? { kind: "search", query: query! }
      : { kind: "read", url: url! },
    event: {
      type: search ? "search" : "note",
      title: purpose,
      detail: query ?? url,
      parent,
      query,
      url,
      status: "pending",
      actor: "reader",
      cost: estimate,
    } as EventInput<"search" | "note">,
  };
}

// A result can carry a real charge and a saved document after a stop or correction.
// Only a current result may suggest more work.
export function settleResearch(
  state: Investigation,
  event: Event,
  kind: Work["kind"],
  result: Results | Document,
) {
  const closed = inactive(state, event);
  const status = closed ?? "complete";
  const error =
    closed &&
    (closed === "outdated" && kind === "search"
      ? "The question changed during search."
      : "This thread is stopped.");
  if (kind === "search") {
    const { results, cost, excludedByDate } = result as Results;
    const detail = results.length
      ? results.map((r) => r.title || r.url).join("\n")
      : "No results for this query.";
    return {
      error,
      update: {
        status,
        cost,
        results,
        detail,
        ...(excludedByDate && { excludedByDate }),
      },
    };
  }
  if (kind === "copy")
    return { error, update: { status }, sourceId: "e" + state.events.length };
  const sourceId = "source-" + event.id;
  const update = { status, cost: 0 };
  if (closed) return { error, update, sourceId };
  const known = new Set(state.events.map((e) => e.url));
  const doc = result as Document;
  known.add(doc.url);
  const leads = (doc.links ?? [])
    .filter((link) => !known.has(link.url))
    .map((link) => ({
      type: "lead" as const,
      parent: sourceId,
      status: "open",
      actor: "reader",
      url: link.url,
      title: link.label || link.url,
      detail: "Linked from " + (doc.title || doc.url),
    }));
  return { update, sourceId, leads };
}

export function failedResearch(
  state: Investigation,
  event: Event,
  reason: string,
  { cost, uncertain }: { cost?: number; uncertain?: boolean },
) {
  return {
    status: inactive(state, event) ?? "failed",
    cost: cost ?? (uncertain ? event.cost : 0),
    detail: reason + (uncertain ? " Charge unconfirmed." : ""),
  };
}
