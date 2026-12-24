import { append } from "./investigation.js";
import { dialogue } from "./conversation.js";

export function beginTurn(state) {
  if (state.modelPending) state.uncertain = true;
  state.modelPending = true;
}

export function recordTurn(
  state,
  { text, cost, tokens, aborted, complete, receipted, metered },
) {
  if (state.modelPending && aborted) state.uncertain = true;
  delete state.modelPending;
  if (metered && !receipted && !cost && !aborted) state.uncertain = true;
  state.modelCost += cost;
  state.tokens += tokens;
  const { turn } = dialogue(state.events);
  const question = turn.kind === "answer" ? turn.message : undefined;
  if (text && state.events.at(-1)?.type !== "report" && (!question || complete))
    append(state, {
      type: "note",
      title: question ? "Answer" : "Investigator",
      detail: text,
      parent: question?.id ?? "claim",
    });
}
