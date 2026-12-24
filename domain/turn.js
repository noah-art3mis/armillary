import { dialogue } from "./conversation.js";

export function beginTurn(state, metered) {
  return {
    allowTools: dialogue(state.events).turn.kind !== "answer",
    update: metered
      ? { modelPending: true, ...(state.modelPending && { uncertain: true }) }
      : undefined,
  };
}

export function settleTurn(
  state,
  { text, cost, tokens, aborted, complete, receipted, metered },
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
      type: "note",
      title: question ? "Answer" : "Investigator",
      detail: text,
      parent: question?.id ?? "claim",
    },
  };
}
