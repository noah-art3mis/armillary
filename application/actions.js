import { admitWork } from "./run.js";
import { operations } from "./operations.js";
import { capture, organize } from "../domain/observation.js";
import { PublicError } from "../domain/rejection.js";
import { dialogue } from "../domain/conversation.js";
import { validateReferences } from "../domain/premises.js";
import {
  append,
  node,
  record,
  inactive,
  classify,
} from "../domain/investigation.js";
import { registerSource } from "./sources.js";

export function actions(session, encode) {
  const { state, research, save } = session;
  let unavailable;
  return operations(session, encode, dispatch);
  async function dispatch(name, args, { reserve, finish }) {
    let pending;
    try {
      if (session.stopReason) throw new PublicError("Investigation paused.");
      const { turn } = dialogue(state.events);
      if (name === "classify") return finish(classify(state, args, turn));
      if (turn.kind === "classify")
        return finish(
          {
            error: "Classify the user message first.",
            message: turn.message,
          },
          true,
        );
      if (turn.kind === "answer")
        return finish(
          {
            error:
              "Answer this question in text using the saved record. Cite evidence IDs in brackets. Do not call tools or revise the report.",
          },
          true,
        );
      const parent = validateReferences(state, args, inactive, name);
      if (name === "record") return finish(record(state, args));
      if (name === "quote") return finish(capture(session, parent, args));
      if (name === "describe") {
        const observations = [
          ...new Set([args.parent, ...(args.links ?? [])]),
        ].map((id) => node(state, id));
        for (const item of observations)
          if (item.type !== "observation" || inactive(state, item))
            throw new PublicError(
              item.id + " must be a current observation. Use quote first.",
            );
        return finish(organize(state, observations, args.assertions));
      }
      if (name === "prior") {
        const cases = await session.recall(args);
        const event = append(state, {
          type: "note",
          title: "Earlier investigations",
          detail: args.purpose,
          parent: parent.id,
          query: args.query,
          cases: cases.map((c) => c.id),
        });
        if (args.sourceId && args.caseId) {
          pending = event;
          event.status = "pending";
          reserve(event);
          const doc = await session.copy(args.caseId, args.sourceId);
          const source = registerSource(
            state,
            event.id,
            doc,
            "e" + state.events.length,
          );
          if (event.status === "pending") event.status = "complete";
          else source.status = event.status;
          return finish({ ...source, regions: doc.regions });
        }
        return finish({ id: event.id, cases });
      }
      if (name === "search" && unavailable) return finish(unavailable, true);
      const estimate = name === "search" ? research.prices.search : 0;
      if (!admitWork(session, estimate)) {
        throw new PublicError(
          "Budget reached. Ask to resume with a revised budget.",
        );
      }
      pending = append(state, {
        type: name === "search" ? "search" : "note",
        title: args.purpose,
        detail: args.query ?? args.url,
        parent: args.parent,
        query: args.query,
        url: args.url,
        status: "pending",
        actor: "reader",
        cost: estimate,
      });
      reserve(pending);
      const signal = session.signal;
      if (name === "search") {
        const { results, cost, excludedByDate } = await research.search(
          args.query,
          {
            signal,
            endPublishedDate: state.endPublishedDate,
          },
        );
        pending.cost = cost;
        pending.results = results;
        if (excludedByDate) pending.excludedByDate = excludedByDate;
        pending.detail = results.length
          ? results.map((r) => r.title || r.url).join("\n")
          : "No results for this query.";
        if (pending.status === "outdated")
          return finish("The question changed during search.", true);
        if (pending.status === "stopped")
          return finish("This thread is stopped.", true);
        pending.status = "complete";
        return finish(pending);
      }
      const doc = await research.read(args.url, {
        signal,
        allowFallback: true,
        endPublishedDate: state.endPublishedDate,
        beforeFallback() {
          signal.throwIfAborted();
          if (
            dialogue(state.events).turn.kind === "classify" ||
            inactive(state, pending)
          )
            throw new PublicError("The question changed before fallback.");
          if (!admitWork(session, research.prices.read)) {
            throw new PublicError("No budget for a fallback copy.");
          }
          pending.cost = research.prices.read;
          save();
        },
      });
      pending.cost = 0;
      const source = registerSource(
        state,
        pending.id,
        doc,
        "source-" + pending.id,
      );
      if (["stopped", "outdated"].includes(pending.status)) {
        source.status = pending.status;
        return finish("This thread is stopped.", true);
      }
      pending.status = "complete";
      const leads = (doc.links ?? [])
        .filter((link) => !state.events.some((e) => e.url === link.url))
        .map((link) =>
          append(state, {
            type: "lead",
            parent: source.id,
            status: "open",
            actor: "reader",
            url: link.url,
            title: link.label || link.url,
            detail: "Linked from " + source.title,
          }),
        );
      return finish({ ...source, outgoing: leads });
    } catch (error) {
      const reason =
        session.stopReason === "user"
          ? "Investigation paused."
          : session.diagnostics.safeMessage(name, error);
      if (pending) {
        pending.status = inactive(state, pending) ?? "failed";
        if (error.uncertain) state.uncertain = true;
        pending.cost = error.cost ?? (error.uncertain ? pending.cost : 0);
        pending.detail =
          reason + (error.uncertain ? " Charge unconfirmed." : "");
      }
      if (!pending) {
        const parent = state.events.find(
          (e) => e.id === args.parent && e.type !== "execution",
        );
        append(state, {
          type: "execution",
          actor: "reader",
          title: "Rejected " + name,
          detail: reason,
          parent: parent?.id ?? "claim",
        });
        return finish(
          {
            error: reason,
            invalid: error instanceof PublicError ? error.invalid : undefined,
            retryable: true,
          },
          true,
        );
      }
      if (error instanceof PublicError && error.searchUnavailable) {
        unavailable = {
          error: reason,
          retryable: false,
          action: error.searchUnavailable,
        };
        return finish(unavailable, true);
      }
      return finish(reason, true);
    }
  }
}
