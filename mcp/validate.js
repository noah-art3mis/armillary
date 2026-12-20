import { requireScope, initial, transition } from "../live/decisions.js";
import { isDeepStrictEqual } from "node:util";

export function validate({ events, paused, source }, event) {
  const byId = new Map(events.map((e) => [e.id, e]));
  const previous = byId.get(event.id);
  if (previous) {
    const { at, ...saved } = previous;
    if (!isDeepStrictEqual(saved, event)) throw Error("Event id already used");
    return null;
  }
  if (paused && event.action !== "resume") throw Error("Investigation paused");
  const state = initial();
  const closed = new Set();
  for (const prior of events) {
    if (prior.action === "advance") {
      transition(state, prior);
      if (prior.event === "leave") closed.add(prior.thread);
      if (prior.decision === "reopen") closed.delete(prior.thread);
    }
    if (prior.action === "set_thread") {
      const { thread } = prior;
      if (prior.state === "closed") {
        closed.add(thread);
        if (state.active?.thread === thread) state.active = null;
        if (state.threads.has(thread)) state.threads.set(thread, "abandon");
      } else {
        closed.delete(thread);
        if (
          state.threads.get(thread) === "abandon" ||
          state.threads.get(thread) === "defer"
        )
          state.threads.set(thread, "available");
      }
    }
  }
  function requireNode(id, ...types) {
    const node = byId.get(id);
    if (!node || !types.includes(node.action))
      throw Error("Expected " + types.join(" or "));
    return node;
  }
  if (event.parent) {
    let node = requireNode(
      event.parent,
      ...{
        open_thread: ["record_claim", "record_passage"],
        record_search: ["open_thread", "record_passage"],
        record_passage: ["open_thread", "record_search", "record_passage"],
      }[event.action],
    );
    while (node) {
      if (closed.has(node.id)) throw Error("Thread closed");
      node = byId.get(node.parent);
    }
  }
  switch (event.action) {
    case "advance": {
      requireScope(event);
      let node = requireNode(event.thread, "open_thread");
      while (node) {
        if (
          closed.has(node.id) &&
          !(event.decision === "reopen" && node.id === event.thread)
        )
          throw Error("Thread closed");
        node = byId.get(node.parent);
      }
      transition(state, event);
      break;
    }
    case "record_claim":
      if (!source.includes(event.quote))
        throw Error("Quote must occur in Source");
      break;
    case "set_thread":
      requireNode(event.thread, "open_thread");
      break;
    case "link_citation":
      requireNode(event.from, "record_passage");
      requireNode(event.to, "record_passage");
      if (event.from === event.to) throw Error("Self citation");
      break;
    case "assess":
      requireNode(event.claim, "record_claim");
      for (const id of event.premises) requireNode(id, "record_passage");
      break;
    case "write_report":
      requireNode(event.claim, "record_claim");
      const relations = new Set(
        event.assessments.map((id) => {
          const assessment = requireNode(id, "assess");
          if (assessment.claim !== event.claim) throw Error("Different claim");
          return assessment.relation;
        }),
      );
      for (const relation of {
        supported: ["supports"],
        contradicted: ["contradicts"],
        mixed: ["supports", "contradicts"],
        unresolved: [],
      }[event.outcome])
        if (!relations.has(relation))
          throw Error("Missing assessment: " + relation);
      break;
  }
  return { ...event, at: new Date().toISOString() };
}
