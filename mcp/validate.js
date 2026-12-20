import { requireScope, initial, transition } from "../live/decisions.js";
import { isDeepStrictEqual } from "node:util";

const claimTypes = ["record_claim", "refine_claim"];

// Replay explicit decisions first so restoring a parent respects later child decisions.
export function inactiveFindings(events) {
  const inactive = new Set();
  for (const e of events) {
    if (e.action !== "set_finding") continue;
    if (e.state === "active") inactive.delete(e.target);
    else inactive.add(e.target);
  }
  for (const e of events) {
    if (
      (e.action === "refine_claim" && inactive.has(e.parent)) ||
      (e.action === "assess" && inactive.has(e.claim))
    )
      inactive.add(e.id);
  }
  return inactive;
}

export function validate({ events, paused, source }, event) {
  const byId = new Map(events.map((e) => [e.id, e]));
  const previous = byId.get(event.id);
  if (previous) {
    const { at, ...saved } = previous;
    if (!isDeepStrictEqual(saved, event)) throw Error("Event id already used");
    return null;
  }
  if (paused && event.action !== "resume") throw Error("Investigation paused");
  const inactive = inactiveFindings(events);
  const state = initial();
  const closed = new Set();
  const revisesFindings = (action) =>
    action === "refine_claim" || action === "set_finding";
  let review = "unstarted";
  for (const prior of events) {
    if (revisesFindings(prior.action) && review !== "unstarted")
      review = "stale";
    if (prior.action === "advance") {
      if (prior.event === "alternative") review = "auditing";
      if (prior.event === "ready") review = "ready";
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
  if (state.finished && revisesFindings(event.action))
    throw Error("Already finished");
  if (review === "auditing" && event.action === "write_report")
    throw Error("Complete the audit with draft and ready before reporting");
  if (
    review === "stale" &&
    (event.action === "write_report" ||
      (event.action === "advance" &&
        ["draft", "ready", "finish"].includes(event.event)))
  )
    throw Error("Challenge the revised findings with alternative before audit");
  function requireNode(id, ...types) {
    const node = byId.get(id);
    if (inactive.has(id)) throw Error("Inactive finding: " + id);
    if (!node || !types.includes(node.action))
      throw Error("Expected " + types.join(" or "));
    return node;
  }
  if (event.parent) {
    let node = requireNode(
      event.parent,
      ...{
        open_thread: [...claimTypes, "record_passage"],
        refine_claim: claimTypes,
        record_search: ["open_thread", "record_passage"],
        record_passage: ["open_thread", "record_search", "record_passage"],
      }[event.action],
    );
    while (node) {
      if (inactive.has(node.id)) throw Error("Inactive finding: " + node.id);
      if (closed.has(node.id)) throw Error("Thread closed");
      node = byId.get(node.parent);
    }
  }
  switch (event.action) {
    case "advance": {
      requireScope(event);

      let node = requireNode(event.thread, "open_thread");
      while (node) {
        if (inactive.has(node.id)) throw Error("Inactive finding: " + node.id);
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
    case "refine_claim":
      requireNode(event.passage, "record_passage");
      break;
    case "record_claim":
      if (!source.includes(event.quote))
        throw Error("Quote must occur in Source");
      break;
    case "set_finding": {
      const target = byId.get(event.target);
      if (!target || !["refine_claim", "assess"].includes(target.action))
        throw Error("Expected refinement or assessment");
      if (inactive.has(target.parent ?? target.claim))
        throw Error("Restore the parent first");
      if ((event.state === "superseded") !== Boolean(event.replacement))
        throw Error("Supply a replacement only when superseding a finding");
      if (event.replacement) {
        const other = requireNode(event.replacement, target.action);
        if (
          target.id === other.id ||
          target.parent !== other.parent ||
          target.claim !== other.claim
        )
          throw Error("Replacement must be a different sibling");
      }
      break;
    }
    case "set_thread":
      requireNode(event.thread, "open_thread");
      break;
    case "link_citation":
      requireNode(event.from, "record_passage");
      requireNode(event.to, "record_passage");
      if (event.from === event.to) throw Error("Self citation");
      break;
    case "assess":
      requireNode(event.claim, ...claimTypes);
      for (const id of event.premises) requireNode(id, "record_passage");
      break;
    case "write_report": {
      requireNode(event.claim, ...claimTypes);
      // Events are append-only. A child always follows its parent.
      const subtree = new Set([event.claim]);
      const leaves = new Set([event.claim]);
      for (const item of events) {
        if (
          inactive.has(item.id) ||
          item.action !== "refine_claim" ||
          !subtree.has(item.parent)
        )
          continue;
        subtree.add(item.id);
        leaves.delete(item.parent);
        leaves.add(item.id);
      }
      const pending = new Set(leaves);
      const relations = new Set(
        event.assessments.map((id) => {
          const assessment = requireNode(id, "assess");
          if (!leaves.has(assessment.claim))
            throw Error("Expected assessment of a current proposition");
          if (
            event.outcome !== "supported" ||
            assessment.relation === "supports"
          )
            pending.delete(assessment.claim);
          return assessment.relation;
        }),
      );
      if (subtree.size > 1 && pending.size)
        throw Error(
          (event.outcome === "supported"
            ? "Missing support for: "
            : "Assess remaining propositions: ") + [...pending].join(", "),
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
  }
  return { ...event, at: new Date().toISOString() };
}
