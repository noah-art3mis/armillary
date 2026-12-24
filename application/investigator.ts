import type { Session } from "./session.ts";
import type { Receipt } from "../domain/turn.ts";
export type Port = ReturnType<typeof investigator>;
import { actions } from "./actions.ts";
import { admitWork } from "./run.ts";
import { startTurn, receiveTurn } from "./turns.ts";

export function investigator(session: Session) {
  const { state, save } = session;
  return {
    tools: (encode: Parameters<typeof actions>[1]) => actions(session, encode),
    submitted() {
      delete state.pendingInput;
      save();
    },
    request() {
      if (!admitWork(session, 0)) return;
      delete session.providerStatus;
      return startTurn(session);
    },
    responseStatus(status: number) {
      session.providerStatus = status;
    },
    received: (response: Receipt) => receiveTurn(session, response),
  };
}
