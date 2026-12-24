import type { Session } from "./session.ts";
import type { Request } from "./actions.ts";
import type { Controls } from "./operations.ts";
import type { Work } from "../domain/research.ts";
import type { Document } from "../domain/events.ts";
type ResearchRequest = Extract<
  Request<Controls>,
  ["prior" | "read" | "search", unknown, Controls]
>;
import {
  planResearch,
  settleResearch,
  failedResearch,
} from "../domain/research.ts";
import { admitWork } from "./run.ts";
import { PublicError } from "../domain/rejection.ts";
import { dialogue } from "../domain/conversation.ts";
import { inactive, node } from "../domain/investigation.ts";
import { append, registerSource } from "./events.ts";

export function researchActions(session: Session) {
  const { state, research } = session;
  let unavailable:
    { error: string; retryable: false; action: string } | undefined;
  return async function execute(
    ...[name, args, { reserve, finish }]: ResearchRequest
  ) {
    let pending;
    try {
      if (name === "search" && unavailable) return finish(unavailable, true);
      // Owner-scoped SQLite recall is synchronous. Reserve the copy before yielding.
      const cases = name === "prior" ? session.recall(args) : undefined;
      const plan = planResearch(name, args, cases, research.prices);
      if (plan.estimate !== undefined && !admitWork(session, plan.estimate))
        throw new PublicError(
          "Budget reached. Ask to resume with a revised budget.",
        );
      const publishedChecks =
        name === "prior" && !args.caseId
          ? session.matchClaims?.(args.query)
          : undefined;
      if (publishedChecks && plan.event.type === "note")
        plan.event.publishedChecks = publishedChecks;
      const event = append(state, plan.event);
      if (!plan.work)
        return finish({
          id: event.id,
          cases,
          ...(publishedChecks && { publishedChecks }),
        });
      pending = event.id;
      reserve(event);
      const result = await perform(session, plan.work, pending);
      const current = node(state, pending);
      const decision = settleResearch(state, current, plan.work.kind, result);
      Object.assign(current, decision.update);
      if (!decision.sourceId)
        return finish(decision.error ?? current, !!decision.error);
      const source = registerSource(
        state,
        pending,
        result as Document,
        decision.sourceId,
      );
      if (decision.error) {
        source.status = current.status;
        return finish(decision.error, true);
      }
      if (decision.leads)
        return finish({
          ...source,
          outgoing: decision.leads.map((lead) => append(state, lead)),
        });
      return finish({ ...source, regions: (result as Document).regions });
    } catch (cause) {
      const error = cause as Error & { uncertain?: boolean; cost?: number };
      if (!pending) throw error;
      const reason =
        session.stopReason === "user"
          ? "Investigation paused."
          : session.diagnostics.safeMessage(name, error);

      const current = node(state, pending);
      Object.assign(current, failedResearch(state, current, reason, error));
      if (error.uncertain) state.uncertain = true;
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
function perform(session: Session, work: Work, id: string) {
  const { state, research, signal } = session;
  const options = { signal, endPublishedDate: state.endPublishedDate };
  if (work.kind === "copy") return session.copy(work.caseId, work.sourceId);
  if (work.kind === "search") return research.search(work.query, options);
  return research.read(work.url, {
    ...options,
    allowFallback: true,
    beforeFallback() {
      signal.throwIfAborted();
      const current = node(state, id);
      if (
        dialogue(state.events).turn.kind === "classify" ||
        inactive(state, current)
      )
        throw new PublicError("The question changed before fallback.");
      if (!admitWork(session, research.prices.read))
        throw new PublicError("No budget for a fallback copy.");
      current.cost = research.prices.read;
      session.save();
    },
  });
}
