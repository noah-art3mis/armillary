import type { Investigation } from "./events.ts";
import { append } from "./investigation.ts";
import { dialogue } from "./conversation.ts";

export function beginTurn(state: Investigation) {
  if (state.modelPending) state.uncertain = true;
  state.modelPending = true;
}

export function recordTurn(
  state: Investigation,
  {
    text,
    cost,
    tokens,
    aborted,
    complete,
    receipted,
    metered,
  }: {
    text?: string;
    cost: number;
    tokens: number;
    aborted: boolean;
    complete: boolean;
    receipted?: boolean;
    metered: boolean;
  },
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
