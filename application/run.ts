import type { Session, Connection, Launcher, Admission } from "./session.ts";
import type { Snapshot } from "../projections/snapshot.ts";
import type { Investigation } from "../domain/events.ts";
import { append, awaitingIntent } from "../domain/investigation.ts";

import { completion } from "../domain/history.ts";

async function interpretImages(session: Session, connection: Connection) {
  const { state, research, signal, save } = session;
  for (const event of state.events) {
    const doc = state.documents[event.id];
    if (!doc?.mime?.startsWith("image/") || session.pausing) continue;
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
    if (!session.canSpend(0)) {
      session.exhausted = true;
      return;
    }
    const { bytes, mime } = await research.original(doc.key!);
    signal.throwIfAborted();
    event.status = "pending";
    event.detail = "Checking the image for visible text and context.";
    save();
    try {
      const reading = await connection.interpret!(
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
    } catch (cause) {
      const error = cause as Error & { uncertain?: boolean; cost?: number };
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

export async function run<C extends Connection>(
  session: Session,
  {
    connection,
    account,
    openInvestigator,
    snapshot,
    reload,
  }: {
    connection?: C;
    account: Admission<C>;
    openInvestigator: Launcher<C>;
    snapshot(state: Investigation): Snapshot;
    reload(): Investigation;
  },
): Promise<Snapshot> {
  const { state } = session;
  const { incident, runFailure } = session.diagnostics;
  let stage = "connect";
  let closing: Promise<void> | undefined;
  session.stop = () =>
    session.investigator && (closing ??= session.investigator.close());
  try {
    connection ??= await account.connect();
    stage = "intake";
    if (state.intake) {
      await interpretImages(session, connection);
      if (session.pausing || session.exhausted) throw Error("Intake paused");
      state.pendingInput!.content = JSON.stringify({
        submission: state.events.map((event) => ({
          ...event,
          regions: state.documents[event.id]?.regions,
        })),
      });
      delete state.intake;
      session.save();
    }
    stage = "runtime";
    session.investigator = await openInvestigator(session, connection);
    stage = "investigate";
    if (!session.pausing) await session.investigator.run(state.pendingInput);
    if (awaitingIntent(state)) {
      state.status = "failed";
      state.error =
        "The investigator did not classify your message. Resume to try again.";
    } else state.status = completion(state.events);
  } catch (error) {
    state.status = "failed";
    if (!session.pausing && !session.exhausted && !account.blocked?.())
      state.failure = runFailure(session, stage, error);
  }
  try {
    await session.stop();
  } catch (error) {
    state.status = "failed";
    state.failure = incident("close", error);
  }
  if (state.modelPending) {
    state.uncertain = true;
    delete state.modelPending;
  }
  if (session.pausing) {
    state.status = "paused";
    delete state.error;
  }
  if (session.exhausted) {
    state.status = "paused";
    state.error = "Budget reached. Review spending before resuming.";
    state.budgetStop = true;
  }
  if (account.blocked?.()) {
    state.status = "paused";
    state.error = "Guest limit reached.";
  }

  if (state.failure) (state.failures ??= []).push(state.failure);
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
    const failed: Snapshot = {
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
