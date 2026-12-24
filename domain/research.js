import { inactive } from "./investigation.js";

export function planResearch(name, args, cases, prices) {
  const { parent, purpose, query, url, sourceId, caseId } = args;
  if (name === "prior") {
    const work =
      sourceId && caseId ? { kind: "copy", caseId, sourceId } : undefined;
    return {
      work,
      event: {
        type: "note",
        title: "Earlier investigations",
        detail: purpose,
        parent,
        query,
        cases: cases.map((c) => c.id),
        ...(work && { status: "pending" }),
      },
    };
  }
  const search = name === "search";
  const estimate = search ? prices.search : 0;
  return {
    estimate,
    work: search ? { kind: "search", query } : { kind: "read", url },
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
    },
  };
}

// A result can carry a real charge and a saved document after a stop or correction.
// Only a current result may suggest more work.
export function settleResearch(state, event, kind, result) {
  const closed = inactive(state, event);
  const status = closed ?? "complete";
  const error =
    closed &&
    (closed === "outdated" && kind === "search"
      ? "The question changed during search."
      : "This thread is stopped.");
  if (kind === "search") {
    const { results, cost, excludedByDate } = result;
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
  known.add(result.url);
  const leads = (result.links ?? [])
    .filter((link) => !known.has(link.url))
    .map((link) => ({
      type: "lead",
      parent: sourceId,
      status: "open",
      actor: "reader",
      url: link.url,
      title: link.label || link.url,
      detail: "Linked from " + (result.title || result.url),
    }));
  return { update, sourceId, leads };
}

export function failedResearch(state, event, reason, { cost, uncertain }) {
  return {
    status: inactive(state, event) ?? "failed",
    cost: cost ?? (uncertain ? event.cost : 0),
    detail: reason + (uncertain ? " Charge unconfirmed." : ""),
  };
}
