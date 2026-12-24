import { operations, type Controls } from "./operations.ts";
import type { Session } from "./session.ts";
import type {
  Description,
  Reply,
  Intent,
  InvestigationEvent,
} from "../domain/events.ts";

import { append } from "./events.ts";
import { reviewReport } from "./review.ts";
import { researchActions } from "./research.ts";

import { capture, organize } from "../domain/observation.ts";
import { PublicError } from "../domain/rejection.ts";
import { dialogue } from "../domain/conversation.ts";
import { validateReferences } from "../domain/premises.ts";
import { record, inactive, classify } from "../domain/investigation.ts";

export type Request<K = string> =
  | [
      name: "classify",
      args: { message: string; intent: Intent; parent?: never },
      key: K,
    ]
  | [name: "record", args: Parameters<typeof record>[1], key: K]
  | [
      name: "quote",
      args: Parameters<typeof capture>[2] & { parent: string },
      key: K,
    ]
  | [
      name: "describe",
      args: { parent: string; links?: string[]; assertions: Description[] },
      key: K,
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
      key: K,
    ]
  | [
      name: "search",
      args: { parent: string; query: string; purpose: string; url?: never },
      key: K,
    ]
  | [
      name: "read",
      args: { parent: string; url: string; purpose: string; query?: never },
      key: K,
    ];
export function actions(
  session: Session,
  encode: (value: unknown, error: boolean) => Reply,
) {
  const { state } = session;
  const research = researchActions(session);
  return operations(session, encode, dispatch);
  async function dispatch(
    ...[name, args, { reserve, finish }]: Request<Controls>
  ) {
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
      if (name === "record" && args.type === "report" && session.review)
        return await reviewReport(session, args, { reserve, finish });
      const at = new Date().toISOString();
      if (name === "record") return finish(record(state, args, at));
      if (name === "quote" || name === "describe") {
        const { events, reply } =
          name === "quote"
            ? capture(state, parent, args, at)
            : organize(state, args, at);
        for (const event of events) state.events.push(event);
        if (events.length) state.updatedAt = at;
        return finish(reply);
      }

      return await research(
        ...([name, args, { reserve, finish }] as Parameters<typeof research>),
      );
    } catch (error) {
      const reason =
        session.stopReason === "user"
          ? "Investigation paused."
          : session.diagnostics.safeMessage(name, error);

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
  }
}
