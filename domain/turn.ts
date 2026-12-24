import type { Investigation } from "./events.ts";
export type Receipt = {
  text?: string;
  cost: number;
  tokens: number;
  aborted: boolean;
  complete?: boolean;
  receipted?: boolean;
};
import { dialogue } from "./conversation.ts";

export function beginTurn(state: Investigation, metered: boolean) {
  return {
    allowTools: dialogue(state.events).turn.kind !== "answer",
    update: metered
      ? { modelPending: true, ...(state.modelPending && { uncertain: true }) }
      : undefined,
  };
}

export function settleTurn(
  state: Investigation,
  {
    text,
    cost,
    tokens,
    aborted,
    complete,
    receipted,
    metered,
  }: Receipt & { metered: boolean },
) {
  const uncertain =
    (state.modelPending && aborted) ||
    (metered && !receipted && !cost && !aborted);
  const update = {
    modelCost: state.modelCost + cost,
    tokens: state.tokens + tokens,
    ...(uncertain && { uncertain: true }),
  };
  const { turn } = dialogue(state.events);
  const question = turn.kind === "answer" ? turn.message : undefined;
  if (
    !text ||
    state.events.at(-1)?.type === "report" ||
    (question && !complete)
  )
    return { update };
  return {
    update,
    note: {
      type: "note" as const,
      title: question ? "Answer" : "Investigator",
      detail: text,
      parent: question?.id ?? "claim",
    },
  };
}
