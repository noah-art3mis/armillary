import { dialogue } from "../domain/conversation.js";
import { append } from "../domain/investigation.js";

import { completion } from "../domain/history.js";

// Admission is sticky for this run. A later cheaper request cannot restart it.
export function admitWork(session, amount) {
  if (
    session.stopReason ||
    session.phase === "closing" ||
    session.phase === "settled"
  )
    return false;
  if (session.canSpend(amount)) return true;
  session.stopReason = "budget";
  return false;
}

async function interpretImages(session, connection) {
  const { state, research, signal, save } = session;
  for (const event of state.events) {
    const doc = state.documents[event.id];
    if (!doc?.mime?.startsWith("image/") || session.stopReason) continue;
    if (event.status === "pending") {
      event.status = "interrupted";
      state.uncertain = true;
      append(state, {
        parent: event.id,
        type: "gap",
        title: "Image reading interrupted",
        detail: "Previous charge unknown. Check the original.",
      });
      save();
      continue;
    }
    if (event.status !== "unread") continue;
    if (!admitWork(session, 0)) return;
    const { bytes, mime } = await research.original(doc.key);
    signal.throwIfAborted();
    event.status = "pending";
    event.detail = "Checking the image for visible text and context.";
    save();
    try {
      const reading = await connection.interpret(
        { type: mime, data: bytes.toString("base64") },
        { signal },
      );
      doc.regions = reading.regions;
      Object.assign(event, {
        status: "complete",
        actor: reading.reader || "visual interpreter",
        detail: [reading.text, ...reading.observations].join("\n"),
        cost: reading.cost,
      });
      if (reading.uncertain) state.uncertain = true;
      state.tokens += reading.usage?.totalTokens ?? 0;
    } catch (error) {
      event.status = "failed";
      event.detail = "Image unread.";
      if (error.uncertain) state.uncertain = true;
      append(state, {
        parent: event.id,
        type: "gap",
        title: "Image unread",
        detail:
          (signal.aborted
            ? "Image reading interrupted"
            : session.diagnostics.safeMessage("image", error)) +
          (error.uncertain ? " Charge unconfirmed." : ""),
        cost: error.cost ?? 0,
      });
    }
    save();
  }
}

export function pause(session) {
  session.stopReason ??= "user";
  session.controller.abort();
  session.stop().catch(() => {});
  return session.task;
}

export function canSteer(session) {
  return session.phase === "investigate" && !session.stopReason;
}

async function investigate(session, { connection, account, openInvestigator }) {
  const { state, signal } = session;
  session.phase = "connect";
  connection ??= await account.connect();
  signal.throwIfAborted();
  if (state.intake) {
    session.phase = "intake";
    await interpretImages(session, connection);
    if (session.stopReason) return;
    state.pendingInput.content = JSON.stringify({
      submission: state.events.map((event) => ({
        ...event,
        regions: state.documents[event.id]?.regions,
      })),
    });
    delete state.intake;
    session.save();
  }
  signal.throwIfAborted();
  session.phase = "runtime";
  session.investigator = await openInvestigator(session, connection);
  signal.throwIfAborted();
  session.phase = "investigate";
  await session.investigator.run(state.pendingInput);
}

function outcome(session, failure) {
  const { state, stopReason } = session;
  if (stopReason === "guest")
    return { status: "paused", error: "Guest limit reached." };
  if (stopReason === "budget")
    return {
      status: "paused",
      budgetStop: true,
      error: "Budget reached. Review spending before resuming.",
    };
  if (stopReason === "user") return { status: "paused" };
  if (failure) return { status: "failed" };
  if (dialogue(state.events).turn.kind === "classify")
    return {
      status: "failed",
      error:
        "The investigator did not classify your message. Resume to try again.",
    };
  return { status: completion(state.events) };
}

export async function run(session, ports) {
  const { account, snapshot, reload } = ports;
  const { state } = session;
  const { incident, runFailure } = session.diagnostics;
  let closing, failure;
  session.stop = async () => {
    if (session.investigator)
      await (closing ??= Promise.resolve().then(() =>
        session.investigator.close(),
      ));
  };
  try {
    await investigate(session, ports);
  } catch (error) {
    if (!session.stopReason && !account.blocked?.())
      failure = runFailure(session, session.phase, error);
  }
  session.phase = "closing";
  try {
    await session.stop();
  } catch (error) {
    failure = incident("close", error);
  }
  if (state.modelPending) {
    state.uncertain = true;
    delete state.modelPending;
  }
  if (account.blocked?.()) session.stopReason = "guest";
  if (failure) {
    state.failure = failure;
    (state.failures ??= []).push(failure);
  }
  Object.assign(state, outcome(session, failure));
  session.phase = "settled";
  try {
    session.save();
    return snapshot(state);
  } catch (error) {
    const failure = incident("save", error, "save_failed", "reload");
    let last;
    try {
      last = snapshot(reload());
    } catch {
      last = snapshot(state);
    }
    const failed = {
      ...last,
      status: "failed",
      failure,
      failures: [...(state.failures ?? []), failure],
      revision: state.revision,
    };
    session.notify(failed);
    return failed;
  }
}
