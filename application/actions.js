import { append } from "./events.js";
import { reviewReport } from "./review.js";
import { researchActions } from "./research.js";
import { operations } from "./operations.js";
import { capture, organize } from "../domain/observation.js";
import { PublicError } from "../domain/rejection.js";
import { dialogue } from "../domain/conversation.js";
import { validateReferences } from "../domain/premises.js";
import { node, record, inactive, classify } from "../domain/investigation.js";

export function actions(session, encode) {
  const { state } = session;
  const research = researchActions(session);
  return operations(session, encode, dispatch);
  async function dispatch(name, args, { reserve, finish }) {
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
      if (name === "quote") return finish(capture(state, parent, args, at));
      if (name === "describe") {
        const observations = [
          ...new Set([args.parent, ...(args.links ?? [])]),
        ].map((id) => node(state, id));
        for (const item of observations)
          if (item.type !== "observation" || inactive(state, item))
            throw new PublicError(
              item.id + " must be a current observation. Use quote first.",
            );
        return finish(organize(state, observations, args.assertions, at));
      }

      return await research(name, args, { reserve, finish });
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
