import { actions } from "./actions.js";
import { admitWork } from "./run.js";
import { startTurn, receiveTurn } from "./turns.js";

export function investigator(session) {
  const { state, save } = session;
  return {
    tools: (encode) => actions(session, encode),
    submitted() {
      delete state.pendingInput;
      save();
    },
    request() {
      if (!admitWork(session, 0)) return;
      delete session.providerStatus;
      return startTurn(session);
    },
    responseStatus(status) {
      session.providerStatus = status;
    },
    received: (response) => receiveTurn(session, response),
  };
}
