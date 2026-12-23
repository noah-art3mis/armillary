import { providerFailure } from "../adapters/openrouter/failure.js";
import { incident, safeMessage } from "../diagnostics.js";
import { append, awaitingIntent } from "../domain/investigation.js";
import { snapshot } from "../projections/snapshot.js";
import { airportModel } from "../fixtures/airport.js";

import { runtime } from "../adapters/pi/investigator.js";
import { completion } from "../domain/history.js";

async function interpretImages(session, connection) {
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
            : safeMessage("image", error)) +
          (error.uncertain ? " Charge unconfirmed." : ""),
        cost: error.cost ?? 0,
      });
    }
    save();
  }
}

function runFailure(session, stage, error) {
  const { providerStatus, state } = session;
  const [code, recovery] =
    error?.code === "provider_auth"
      ? ["provider_auth", "reconnect"]
      : providerFailure(providerStatus);
  const guest = state.funding?.openrouter === "guest";
  return incident(
    providerStatus >= 400 ? "model" : stage,
    error,
    code,
    guest && code !== "internal" ? "wait" : recovery,
  );
}

export async function run(
  session,
  { connection, account, providers, dir, reload },
) {
  const { state } = session;
  let stage = "connect";
  let closing;
  session.stop = () => session.pi && (closing ??= session.pi.close());
  try {
    connection ??=
      state.provider === "airport"
        ? airportModel()
        : account
          ? await account.connect()
          : await providers.connect(state.provider, state.modelId);
    stage = "intake";
    if (state.intake) {
      await interpretImages(session, connection);
      if (session.pausing || session.exhausted) throw Error("Intake paused");
      state.pendingInput.content = JSON.stringify({
        submission: state.events,
      });
      delete state.intake;
      session.save();
    }
    stage = "runtime";
    session.pi = await runtime(session, connection, dir);
    stage = "investigate";
    if (!session.pausing) await session.pi.run(state.pendingInput);
    if (awaitingIntent(state)) {
      state.status = "failed";
      state.error =
        "The investigator did not classify your message. Resume to try again.";
    } else state.status = completion(state.events);
  } catch (error) {
    state.status = "failed";
    if (!session.pausing && !session.exhausted && !account?.blocked())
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
  if (account?.blocked()) {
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
