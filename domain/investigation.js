import { validateAssessment, scopeStatements } from "./frames.js";
import { PublicError } from "./rejection.js";
export function append(state, event) {
  const at = new Date().toISOString();
  const entry = {
    id: "e" + state.events.length,
    actor: "investigator",
    ...event,
    at,
  };
  state.events.push(entry);
  state.updatedAt = at;
  return entry;
}
export function node(state, id) {
  const found = state.events.find((e) => e.id === id);
  if (!found) throw new PublicError("Unknown item " + id);
  return found;
}
export function register(state, parent, doc, id) {
  const source = append(state, {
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
  });
  state.documents[source.id] = doc;
  return source;
}
export function awaitingIntent(state) {
  return state.events.find(
    (e) => e.type === "message" && e.actor === "user" && !e.intent,
  );
}
export function classify(state, args) {
  const event = awaitingIntent(state);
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
export function checksOrResolves(event, has) {
  return event.checks?.some((c) => has(c.target)) || event.resolves?.some(has);
}
export function affected(state, id) {
  const ids = new Set([id]);
  for (const event of state.events) {
    if (
      ids.has(event.parent) ||
      checksOrResolves(event, (id) => ids.has(id)) ||
      event.links?.some((ref) => ids.has(ref))
    )
      ids.add(event.id);
  }
  return ids;
}
export function revise(state, target, status) {
  for (const id of affected(state, target)) {
    const event = node(state, id);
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
  for (let e = item; e; e = e.parent && node(state, e.parent)) {
    if (["stopped", "outdated"].includes(e.status)) return e.status;
  }
}
export function record(state, args) {
  if (args.scopes) {
    if (args.type !== "question")
      throw new PublicError("Use scopes on a question.");
    args = {
      ...args,
      scopes: scopeStatements(args.scopes, state.events[0].title),
    };
  }
  validateAssessment(state.events, args);
  if (args.type === "correction") revise(state, args.parent, "outdated");
  if (args.material || args.resolves?.length)
    for (const item of state.events)
      if (item.type === "report" && !inactive(state, item))
        item.status = "outdated";
  const event = append(state, args);
  if (event.type === "lead") event.status = "open";
  return event;
}
