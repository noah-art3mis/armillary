import type { Session } from "./session.ts";
import type { Receipt } from "../domain/turn.ts";
import { append } from "./events.ts";
import { beginTurn, settleTurn } from "../domain/turn.ts";

export function startTurn({ state, metered, save }: Session) {
  const { allowTools, update } = beginTurn(state, metered);
  if (update) {
    Object.assign(state, update);
    save();
  }
  return { allowTools };
}

export function receiveTurn(
  { state, metered, save }: Session,
  response: Receipt,
) {
  const { update, note } = settleTurn(state, { ...response, metered });
  delete state.modelPending;
  Object.assign(state, update);
  if (note) append(state, note);
  save();
}
