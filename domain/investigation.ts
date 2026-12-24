import type {
  Document,
  EventInput,
  InvestigationEvent as Event,
  Investigation,
  Intent,
  Description,
} from "./events.ts";
import { reconcileHistory } from "./history.ts";
import { dependsOnParent, checksOrResolves } from "./dependencies.ts";
import { validateAssessment, scopeStatements } from "./frames.ts";
import { PublicError } from "./rejection.ts";
export function append<T extends EventInput>(
  state: Investigation,
  event: T,
): Event<T["type"]>;
export function append(state: Investigation, event: EventInput): Event {
  const at = new Date().toISOString();
  const entry = {
    id: "e" + state.events.length,
    actor: "investigator",
    ...event,
    at,
  } as Event;
  state.events.push(entry);
  state.updatedAt = at;
  return entry;
}
export function node(state: Investigation, id: string) {
  const found = state.events.find((e) => e.id === id);
  if (!found) throw new PublicError("Unknown item " + id);
  return found;
}
export function register(
  state: Investigation,
  parent: string,
  doc: Document,
  id: string,
) {
  const source = append(state, {
    id,
    type: "source",
    title: doc.title || doc.url!,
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
export function awaitingIntent(state: Investigation) {
  return state.events.find(
    (e): e is Event<"message"> =>
      e.type === "message" && e.actor === "user" && !e.intent,
  );
}
export function classify(
  state: Investigation,
  args: { message: string; intent: Intent },
) {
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
  if (args.intent !== "question") Object.assign(event, { type: args.intent });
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

export function affected(state: Investigation, id: string) {
  const ids = new Set([id]);
  for (const event of state.events) {
    if (
      (event.parent !== undefined && ids.has(event.parent)) ||
      checksOrResolves(event, (id) => ids.has(id)) ||
      event.links?.some((ref) => ids.has(ref))
    )
      ids.add(event.id);
  }
  return ids;
}
export function revise(
  state: Investigation,
  target: string,
  status: "outdated" | "stopped",
) {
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
export function inactive(state: Investigation, item: Event) {
  for (let e: Event | undefined = item; e;) {
    if (["stopped", "outdated"].includes(e.status ?? "")) return e.status;
    const parent: Event | undefined = e.parent
      ? node(state, e.parent)
      : undefined;
    if (!dependsOnParent(e, parent)) return;
    e = parent;
  }
}
export function record(
  state: Investigation,
  args:
    | EventInput<"lead" | "gap" | "correction" | "note" | "finding" | "report">
    | (Omit<EventInput<"question">, "scopes"> & { scopes?: Description[] }),
) {
  if (args.scopes) {
    if (args.type !== "question")
      throw new PublicError("Use scopes on a question.");
    args = {
      ...args,
      scopes: scopeStatements(args.scopes, state.events[0].title),
    };
  }
  validateAssessment(state.events, args as EventInput);
  if (args.type === "correction") revise(state, args.parent, "outdated");
  const event = append(state, args as EventInput);
  reconcileHistory(state.events);
  if (event.type === "lead") event.status = "open";
  return event;
}
