import type { Session } from "./session.ts";
import type {
  Description,
  Reply,
  Intent,
  InvestigationEvent,
} from "../domain/events.ts";
import { capture, organize } from "../domain/observation.ts";
import { PublicError } from "../domain/rejection.ts";
import { followUp } from "../domain/history.ts";
import { validateReferences } from "../domain/premises.ts";
import {
  append,
  node,
  record,
  inactive,
  classify,
  awaitingIntent,
} from "../domain/investigation.ts";
import { registerSource } from "./sources.ts";

type Request =
  | [
      name: "classify",
      args: { message: string; intent: Intent; parent?: never },
      key: string,
    ]
  | [name: "record", args: Parameters<typeof record>[1], key: string]
  | [
      name: "quote",
      args: Parameters<typeof capture>[2] & { parent: string },
      key: string,
    ]
  | [
      name: "describe",
      args: { parent: string; links?: string[]; assertions: Description[] },
      key: string,
    ]
  | [
      name: "prior",
      args: {
        parent: string;
        query: string;
        purpose: string;
        sourceId?: string;
        caseId?: string;
      },
      key: string,
    ]
  | [
      name: "search",
      args: { parent: string; query: string; purpose: string; url?: never },
      key: string,
    ]
  | [
      name: "read",
      args: { parent: string; url: string; purpose: string; query?: never },
      key: string,
    ];
export function actions(
  session: Session,
  encode: (value: unknown, error: boolean) => Reply,
) {
  const { state, research, save } = session;
  let unavailable:
    { error: string; retryable: false; action: string } | undefined;
  return async function execute(...[name, args, key]: Request) {
    const old = state.operations[key];
    // A previously recorded intent protects the external call even if the
    // process exited between response receipt and Durable's transcript commit.
    if (old) {
      if (old.reply) return old.reply;
      const action = node(state, old.id!);
      action.status = "interrupted";
      if (action.cost) state.uncertain = true;
      action.detail =
        "The previous attempt was interrupted. Its outcome is unknown.";
      old.reply = encode(action.detail, true);
      save();
      return old.reply;
    }
    let pending: InvestigationEvent<"search" | "note"> | undefined;
    function finish(value: unknown, error = false) {
      const reply = encode(value, error);
      state.operations[key] = { reply };
      // The intent is durable. A failed checkpoint must not erase the receipt
      // or turn completed work into a rejected action. The next save includes it.
      try {
        save();
      } catch (cause) {
        (state.failures ??= []).push(
          session.diagnostics.incident(
            "tool_save",
            cause,
            "save_failed",
            "reload",
          ),
        );
      }
      return reply;
    }
    try {
      if (session.pausing) throw new PublicError("Investigation paused.");
      if (name === "classify") return finish(classify(state, args));
      const pendingMessage = awaitingIntent(state);
      if (pendingMessage)
        return finish(
          {
            error: "Classify the user message first.",
            message: pendingMessage,
          },
          true,
        );
      if (followUp(state.events))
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
        return finish(
          organize(
            state,
            observations as InvestigationEvent<"observation">[],
            args.assertions,
          ),
        );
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
          const doc = await session.copy(args.caseId, args.sourceId);
          const source = registerSource(
            state,
            event.id,
            doc,
            "e" + state.events.length,
          );
          if (event.status === "stopped") source.status = "stopped";
          return finish({ ...source, regions: doc.regions });
        }
        return finish({ id: event.id, cases });
      }
      if (name === "search" && unavailable) return finish(unavailable, true);
      const estimate = name === "search" ? research.prices.search : 0;
      if (!session.canSpend(estimate)) {
        session.exhausted = true;
        throw new PublicError(
          "Budget reached. Ask to resume with a revised budget.",
        );
      }
      pending = append(state, {
        ...(name === "search"
          ? { type: "search" as const, query: args.query, url: args.url }
          : { type: "note" as const, query: args.query, url: args.url }),
        title: args.purpose,
        detail: args.query ?? args.url,
        parent: args.parent,
        status: "pending",
        actor: "reader",
        cost: estimate,
      });
      state.operations[key] = { id: pending.id };
      save();
      const signal = session.signal;
      if (name === "search" && pending.type === "search") {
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
      const doc = await research.read(args.url!, {
        signal,
        allowFallback: true,
        endPublishedDate: state.endPublishedDate,
        beforeFallback() {
          signal.throwIfAborted();
          if (awaitingIntent(state) || inactive(state, pending!))
            throw new PublicError("The question changed before fallback.");
          if (session.exhausted || !session.canSpend(research.prices.read)) {
            session.exhausted = true;
            throw new PublicError("No budget for a fallback copy.");
          }
          pending!.cost = research.prices.read;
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
      if (["stopped", "outdated"].includes(pending.status ?? "")) {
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
    } catch (cause) {
      const error = cause as Error & { cost?: number; uncertain?: boolean };
      const reason = session.pausing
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
  };
}
