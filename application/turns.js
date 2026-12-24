import { append } from "../domain/investigation.js";
import { beginTurn, settleTurn } from "../domain/turn.js";

export function startTurn({ state, metered, save }) {
  const { allowTools, update } = beginTurn(state, metered);
  if (update) {
    Object.assign(state, update);
    save();
  }
  return { allowTools };
}

export function receiveTurn({ state, metered, save }, response) {
  const { update, note } = settleTurn(state, { ...response, metered });
  delete state.modelPending;
  Object.assign(state, update);
  if (note) append(state, note);
  save();
}
