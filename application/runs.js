import { PublicError } from "../domain/rejection.js";
import { run, pause } from "./run.js";

// Only one owner per case. Deferred starts are single-use and exist only
// while this process is alive. Reopening a saved case never consumes one.
export function caseRuns({
  store,
  admit,
  checkSession,
  onIdle,
  openInvestigator,
  diagnostics,
  defer,
  snapshot,
  makeSession,
}) {
  const owners = new Map();
  let closing;
  async function drain() {
    // Each operation reports its own failure to its caller. Close waits for
    // every owner, including failed removals, before releasing storage.
    await Promise.allSettled(
      [...owners.values()].map((entry) =>
        entry.kind === "running" ? pause(entry.session) : entry.task,
      ),
    );
    owners.clear();
    store.close();
  }
  function writable(id) {
    if (closing || owners.get(id)?.kind === "removing")
      throw new PublicError("Resume the investigation first.");
  }
  function active(id) {
    const entry = owners.get(id);
    return entry?.kind === "running" ? entry.session : undefined;
  }
  function cancel(id) {
    if (owners.get(id)?.kind === "deferred") owners.delete(id);
  }
  function current(id) {
    const session = active(id);
    const state = session?.state ?? store.load(id);
    if (!session && state.status === "running") {
      state.status = "paused";
      if (state.modelPending) state.uncertain = true;
    }
    return state;
  }
  function launch(state, input, { connection, admitted } = {}) {
    writable(state.id);
    checkSession?.();
    delete state.failure;
    delete state.error;
    if (input)
      state.pendingInput = { content: input, requestId: crypto.randomUUID() };
    if (defer) {
      state.status = "paused";
      state.updatedAt = new Date().toISOString();
      state.revision = (state.revision ?? 0) + 1;
      store.save(state);
      const start = crypto.randomUUID();
      owners.set(state.id, { kind: "deferred", start });
      return {
        ...snapshot(state),
        status: "running",
        start,
      };
    }
    return begin(state, connection, admitted);
  }
  function begin(state, connection, admitted) {
    const account = admitted ?? admit(state);
    try {
      return startRun(makeSession(state, account), connection, account);
    } catch (error) {
      if (!admitted) account.release?.({ cancelIntake: true });
      throw error;
    }
  }
  function startRun(session, connection, account) {
    const { state } = session;
    const { id } = state;
    state.status = "running";

    session.save();
    owners.set(id, { kind: "running", session });
    session.task = run(session, {
      connection,
      account,
      openInvestigator,
      snapshot,
      reload: () => store.load(id),
    })
      .finally(() => {
        if (active(id) === session) owners.delete(id);
        account.release?.();
        onIdle?.();
      })
      .catch((error) => {
        const failure = diagnostics.incident(
          "cleanup",
          error,
          "internal",
          "reload",
        );
        const failed = { ...snapshot(state), status: "failed", failure };
        session.notify(failed);
        return failed;
      });
    return snapshot(state);
  }

  return {
    launch,
    async intake(id, prepare) {
      writable(id);
      const entry = { kind: "intake", task: Promise.resolve().then(prepare) };
      owners.set(id, entry);
      try {
        return await entry.task;
      } finally {
        // Successful launch has already handed ownership to a run or a start ticket.
        if (owners.get(id) === entry) owners.delete(id);
      }
    },
    active,
    current,
    writable,
    watch(id, send, start) {
      if (!closing && start && owners.get(id)?.start === start) {
        owners.delete(id);
        checkSession?.();
        begin(current(id));
      }
      const session = active(id);
      session?.watchers.add(send);
      send(snapshot(current(id)));
      return () => {
        if (
          session?.watchers.delete(send) &&
          !session.watchers.size &&
          active(id) === session
        )
          void pause(session);
      };
    },
    pause(state) {
      const { id } = state;
      const session = active(id);
      cancel(id);
      return session ? pause(session) : snapshot(state);
    },
    resume(state, budget) {
      const session = active(state.id);
      if (session || state.status === "done")
        throw new PublicError("This case is not paused.");

      if (budget !== undefined) state.budget = budget;
      const again =
        !state.pendingInput &&
        (state.budgetStop ||
          state.status === "failed" ||
          state.status === "incomplete");
      delete state.budgetStop;
      return launch(
        state,
        again
          ? "Continue from the saved evidence. Repair rejected references using the tool feedback. Read and quote sources before recording findings. Link a report to accepted findings or genuine gaps. If you cannot finish, explain what is missing."
          : undefined,
      );
    },
    busy() {
      return [...owners.values()].some((entry) => entry.kind === "running");
    },
    async remove(id, drop) {
      writable(id);
      const session = active(id);
      const task = Promise.resolve().then(async () => {
        if (session) await pause(session);
        await drop();
      });
      owners.set(id, { kind: "removing", task });
      try {
        await task;
      } finally {
        owners.delete(id);
      }
    },
    close() {
      if (!closing) {
        closing = Promise.withResolvers();
        closing.resolve(drain());
      }
      return closing.promise;
    },
  };
}
