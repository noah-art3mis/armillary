import { partition, reconcileHistory } from "./history.js";
import { dependsOnParent, reachable } from "./dependencies.js";
import { validateAssessment, scopeStatements } from "./frames.js";
import { PublicError } from "./rejection.js";
export function eventAt(index, event, at) {
  return {
    id: "e" + index,
    actor: "investigator",
    ...event,
    at,
  };
}

export function append(state, event, at) {
  const entry = eventAt(state.events.length, event, at);
  state.events.push(entry);
  state.updatedAt = at;
  return entry;
}
export function node(state, id) {
  const found = state.events.find((e) => e.id === id);
  if (!found) throw new PublicError("Unknown item " + id);
  return found;
}
export function register(state, parent, doc, id, at) {
  const source = append(
    state,
    {
      id,
      type: "source",
      title: doc.title || doc.url,
      detail: doc.text,
      actor: "reader",
      parent,
      url: doc.url,
      sha256: doc.sha256,
      capturedAt: doc.at,
      fromCase: doc.fromCase,
      fromSource: doc.fromSource,
      origin: doc.origin,
      publishedDate: doc.publishedDate,
      dateWarning: doc.dateWarning,
      cost: doc.cost,
    },
    at,
  );
  state.documents[source.id] = doc;
  return source;
}
export function classify(state, args, turn) {
  const event = turn.kind === "classify" ? turn.message : undefined;
  if (!event || event.id !== args.message) {
    const kind =
      state.events.find((e) => e.id === args.message)?.type ?? "unknown";
    throw new PublicError(
      args.message +
        " (" +
        kind +
        "): " +
        (event
          ? "Classify pending message " + event.id + " first."
          : "There is no pending message. Continue without classifying."),
    );
  }
  event.intent = args.intent;
  if (args.intent !== "question") event.type = args.intent;
  if (args.intent === "correction") {
    revise(state, event.parent, "outdated");
    // A read may have finished while its user's message waited for steering.
    const related = affected(state, event.parent);
    for (const e of state.events.slice(state.events.indexOf(event) + 1)) {
      if (
        related.has(e.id) &&
        ["source", "lead", "observation", "assertion", "gap"].includes(
          e.type,
        ) &&
        e.status !== "stopped"
      )
        e.status = "outdated";
    }
  }
  return event;
}

export function affected(state, id) {
  return reachable(state.events, [id], dependsOnParent);
}
export function revise(state, target, status) {
  const ids =
    status === "stopped"
      ? reachable(state.events, [target])
      : affected(state, target);
  for (const event of state.events) {
    if (!ids.has(event.id)) continue;
    if (status === "outdated" && event.status === "pending")
      event.status = "outdated";
    if (
      event.status !== "stopped" &&
      (status === "stopped" ||
        event.scopes?.length ||
        ["observation", "assertion", "gap", "finding", "report"].includes(
          event.type,
        ))
    )
      event.status = status;
  }
}
export function inactive(state, item) {
  for (let e = item; e;) {
    if (["stopped", "outdated"].includes(e.status)) return e.status;
    const parent = e.parent && node(state, e.parent);
    if (!dependsOnParent(e, parent)) return;
    e = parent;
  }
}
export function record(state, args, at) {
  if (args.scopes) {
    if (args.type !== "question")
      throw new PublicError("Use scopes on a question.");
    args = {
      ...args,
      scopes: scopeStatements(args.scopes, state.events[0].title),
    };
  }
  validateAssessment(partition(state.events), args);
  if (args.type === "correction") revise(state, args.parent, "outdated");
  const event = append(state, args, at);
  reconcileHistory(state.events);
  if (event.type === "lead") event.status = "open";
  return event;
}
