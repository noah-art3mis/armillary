import type { Request } from "./actions.ts";
import type { Session } from "./session.ts";
import type { Reply } from "../domain/events.ts";
export type Controls = {
  reserve(event: { id: string }): void;
  finish(value: unknown, error?: boolean): Reply;
};
import { node } from "../domain/investigation.ts";

// A task is new, running in this process, interrupted after a durable
// reservation, or settled. Only the last two states survive a restart.
export function operations(
  session: Session,
  encode: (value: unknown, error: boolean) => Reply,
  dispatch: (...args: Request<Controls>) => Promise<Reply>,
) {
  const { state, save } = session;
  const running = new Map<string, Promise<Reply>>();
  return async function execute(...[name, args, key]: Request) {
    if (running.has(key)) return running.get(key)!;
    const old = state.operations[key];
    // A previously recorded intent protects the external call even if the
    // process exited between response receipt and Durable's transcript commit.
    if (old) {
      if (Object.hasOwn(old, "reply")) return old.reply!;
      const action = node(state, old.id!);
      if (action.status === "pending") action.status = "interrupted";
      if (action.cost) state.uncertain = true;
      action.detail =
        "The previous attempt was interrupted. Its outcome is unknown.";
      old.reply = encode(action.detail, true);
      save();
      return old.reply;
    }

    function finish(value: unknown, error = false) {
      const reply = encode(value, error);
      state.operations[key] = { reply };
      // The intent is durable. A failed checkpoint must not erase the receipt
      // or turn completed work into a rejected action. The next save includes it.
      try {
        save();
      } catch (cause) {
        (state.failures ??= []).push(
          session.diagnostics.incident(
            "tool_save",
            cause,
            "save_failed",
            "reload",
          ),
        );
      }
      return reply;
    }

    function reserve(event: { id: string }) {
      state.operations[key] = { id: event.id };
      save();
    }
    // Publish ownership before dispatch. A checkpoint can synchronously notify watchers.
    const task = Promise.withResolvers<Reply>();
    running.set(key, task.promise);
    try {
      task.resolve(
        dispatch(...([name, args, { reserve, finish }] as Request<Controls>)),
      );
      return await task.promise;
    } finally {
      running.delete(key);
    }
  };
}
