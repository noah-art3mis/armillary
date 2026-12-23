import { PublicError } from "../domain/rejection.js";
import {
  requireScope,
  initial,
  transition,
  setThread,
} from "../live/decisions.js";
import { isDeepStrictEqual } from "node:util";

import { inactiveDecisions } from "../live/findings.js";

const claimTypes = ["record_claim", "refine_claim"];
export function inactiveFindings(events) {
  return new Set(inactiveDecisions(events).keys());
}

export function validate({ events, paused, source }, event) {
  const byId = new Map(events.map((e) => [e.id, e]));
  const previous = byId.get(event.id);
  if (previous) {
    const { at, ...saved } = previous;
    if (!isDeepStrictEqual(saved, event))
      throw new PublicError("Event id already used");
    return null;
  }
  if (paused && event.action !== "resume")
    throw new PublicError("Investigation paused");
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
      setThread(state, prior);
      if (prior.state === "closed") closed.add(prior.thread);
      else closed.delete(prior.thread);
    }
  }
  if (state.finished && revisesFindings(event.action))
    throw new PublicError("Already finished");
  if (review === "auditing" && event.action === "write_report")
    throw new PublicError(
      "Complete the audit with draft and ready before reporting",
    );
  if (
    review === "stale" &&
    (event.action === "write_report" ||
      (event.action === "advance" &&
        ["draft", "ready", "finish"].includes(event.event)))
  )
    throw new PublicError(
      "Challenge the revised findings with alternative before audit",
    );
  function requireNode(id, ...types) {
    const node = byId.get(id);
    if (inactive.has(id)) throw new PublicError("Inactive finding: " + id);
    if (!node || !types.includes(node.action))
      throw new PublicError("Expected " + types.join(" or "));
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
      if (inactive.has(node.id))
        throw new PublicError("Inactive finding: " + node.id);
      if (closed.has(node.id)) throw new PublicError("Thread closed");
      node = byId.get(node.parent);
    }
  }
  switch (event.action) {
    case "advance": {
      requireScope(event);

      let node = requireNode(event.thread, "open_thread");
      while (node) {
        if (inactive.has(node.id))
          throw new PublicError("Inactive finding: " + node.id);
        if (
          closed.has(node.id) &&
          !(event.decision === "reopen" && node.id === event.thread)
        )
          throw new PublicError("Thread closed");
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
        throw new PublicError("Quote must occur in Source");
      break;
    case "set_finding": {
      const target = byId.get(event.target);
      if (!target || !["refine_claim", "assess"].includes(target.action))
        throw new PublicError("Expected refinement or assessment");
      if (inactive.has(target.parent ?? target.claim))
        throw new PublicError("Restore the parent first");
      if ((event.state === "superseded") !== Boolean(event.replacement))
        throw new PublicError(
          "Supply a replacement only when superseding a finding",
        );
      if (event.replacement) {
        const other = requireNode(event.replacement, target.action);
        if (
          target.id === other.id ||
          target.parent !== other.parent ||
          target.claim !== other.claim
        )
          throw new PublicError("Replacement must be a different sibling");
      }
      break;
    }
    case "set_thread":
      requireNode(event.thread, "open_thread");
      break;
    case "link_citation":
      requireNode(event.from, "record_passage");
      requireNode(event.to, "record_passage");
      if (event.from === event.to) throw new PublicError("Self citation");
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
            throw new PublicError(
              "Expected assessment of a current proposition",
            );
          if (
            event.outcome !== "supported" ||
            assessment.relation === "supports"
          )
            pending.delete(assessment.claim);
          return assessment.relation;
        }),
      );
      if (subtree.size > 1 && pending.size)
        throw new PublicError(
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
          throw new PublicError("Missing assessment: " + relation);
      break;
    }
  }
  return { ...event, at: new Date().toISOString() };
}
