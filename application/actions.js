import { append } from "./events.js";
import { reviewReport } from "./review.js";
import { researchActions } from "./research.js";
import { operations } from "./operations.js";
import { capture, organize } from "../domain/observation.js";
import { PublicError } from "../domain/rejection.js";
import { dialogue } from "../domain/conversation.js";
import { validateReferences } from "../domain/premises.js";
import { record, inactive, classify } from "../domain/investigation.js";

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
      if (name === "quote" || name === "describe") {
        const { events, reply } =
          name === "quote"
            ? capture(state, parent, args, at)
            : organize(state, args, at);
        for (const event of events) state.events.push(event);
        if (events.length) state.updatedAt = at;
        return finish(reply);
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
