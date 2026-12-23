import { PublicError } from "../domain/rejection.js";
import { incident } from "../diagnostics.js";
import { run } from "./run.js";
import { mapEvents } from "./web/events.js";

import { defaultModel } from "./catalog.js";
import { resolveReferences } from "../domain/references.js";
import { randomUUID } from "node:crypto";
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { openStore } from "../adapters/sqlite/investigations.js";
import { append, node, revise } from "../domain/investigation.js";
import { registerSource } from "../application/sources.js";
import { snapshot } from "../projections/snapshot.js";
import { totalCost, canSpend } from "../domain/spending.js";
import { airportModel, airportResearch, claim } from "./airport.js";
import { createResearch } from "./research/index.js";

function thumbnail(events) {
  const cards = mapEvents(events, new Set());
  const indexes = new Map(Object.keys(cards).map((id, i) => [id, i]));
  return Object.values(cards).map((c) => [
    indexes.get(c.parent) ?? -1,
    c.kind,
    c.inactive ? null : (c.verdict ?? c.stance ?? null),
  ]);
}

export function openCases({
  dir,
  defer = false,
  providers,
  research = createResearch,
  hosted,
  apiKey,
}) {
  const store = openStore(dir),
    sessions = new Map(),
    tickets = new Map();
  const path = (id) => join(dir, id);
  const sources = (id) => research({ dir: path(id), apiKey });
  let closed = false;
  function current(id) {
    const state = sessions.get(id)?.state ?? store.load(id);
    if (!sessions.has(id) && state.status === "running") {
      state.status = "paused";
      if (state.modelPending) state.uncertain = true;
    }
    return state;
  }
  function launch(state, input, connection, ready = false, admitted) {
    hosted?.checkSession();
    delete state.failure;
    delete state.error;
    if (input) state.pendingInput = { content: input, requestId: randomUUID() };
    if (defer && !ready) {
      const start = randomUUID();
      tickets.set(state.id, start);
      state.status = "paused";
      state.updatedAt = new Date().toISOString();
      state.revision = (state.revision ?? 0) + 1;
      store.save(state);
      return { ...snapshot(state), status: "running", start };
    }
    const account =
      hosted && state.provider !== "airport"
        ? (admitted ?? hosted.begin(state))
        : null;
    try {
      return startRun(state, connection, account);
    } catch (error) {
      if (!admitted) account?.release({ cancelIntake: true });
      throw error;
    }
  }
  function startRun(state, connection, account) {
    const { id } = state;
    const controller = new AbortController();
    const session = {
      watchers: new Set(),
      state,
      signal: controller.signal,
      controller,
      research:
        state.provider === "airport"
          ? airportResearch(sources(id))
          : account
            ? account.research(path(id))
            : sources(id),
      async copy(caseId, sourceId) {
        const prior = current(caseId);
        const doc = prior.documents[sourceId];
        if (!doc?.key) throw new PublicError("Select an archived source.");
        const { bytes, mime } = await sources(prior.id).original(doc.key);
        const saved = await session.research.upload(
          {
            name: doc.title,
            type: mime,
            data: bytes.toString("base64"),
          },
          session.signal,
        );
        return {
          ...doc,
          key: saved.key,
          cost: 0,
          fromCase: prior.id,
          fromSource: sourceId,
        };
      },
      recall({ query, caseId }) {
        // All archive copies must first pass this lookup.
        const prior = store
          .list()
          .filter(
            (c) =>
              c.id !== id &&
              c.provider !== "airport" &&
              state.provider !== "airport",
          );
        if (caseId) {
          if (!prior.some((c) => c.id === caseId))
            throw new PublicError("Previous case not found");
          const { title, events } = current(caseId);
          return [
            {
              id: caseId,
              title,
              events: events
                .filter((e) =>
                  ["source", "finding", "gap", "passage"].includes(e.type),
                )
                .map(({ id, title, type, status, quote, url }) => ({
                  id,
                  title,
                  type,
                  status,
                  quote,
                  url,
                })),
            },
          ];
        }
        return prior.filter((c) =>
          c.title.toLowerCase().includes(query.toLowerCase()),
        );
      },
      save() {
        state.revision = (state.revision ?? 0) + 1;
        state.cost = totalCost(state);
        state.updatedAt = new Date().toISOString();
        store.save(state);
        if (session.watchers.size) session.notify(snapshot(state));
      },
      notify(data) {
        for (const send of session.watchers) {
          try {
            send(data);
          } catch (error) {
            session.watchers.delete(send);
            incident("notify", error);
          }
        }
      },
      canSpend(amount) {
        return canSpend(state, amount);
      },
    };
    state.status = "running";

    session.save();
    sessions.set(id, session);
    session.task = run(session, {
      connection,
      account,
      providers,
      dir: path(id),
      reload: () => store.load(id),
    })
      .finally(() => {
        sessions.delete(id);
        account?.release();
        hosted?.onIdle();
      })
      .catch((error) => {
        const failure = incident("cleanup", error, "internal", "reload");
        const failed = { ...snapshot(state), status: "failed", failure };
        session.notify(failed);
        return failed;
      });
    return snapshot(state);
  }
  async function pause(session) {
    session.pausing = true;
    session.controller.abort();
    session.stop()?.catch(() => {});
    return session.task;
  }
  return {
    async create(
      {
        provider,
        modelId = provider === "openrouter" ? defaultModel : undefined,
        funding,
        sampleId,
        searchProvider = "exa",
        text = "",
        files = [],
        budget,
        time,
        place,
        endPublishedDate,
      },
      signal = new AbortController().signal,
    ) {
      const id = randomUUID();
      const example = provider === "airport";
      const title = example
        ? claim
        : text.trim() || files.map((f) => f.name).join(", ");
      const state = {
        id,
        title,
        provider,
        ...(funding && { funding }),
        ...(!example && sampleId && { sampleId }),
        ...(!example && { modelId, searchProvider, endPublishedDate }),
        budget,
        events: [],
        operations: {},
        documents: {},
        modelCost: 0,
        tokens: 0,
        cost: 0,
      };
      const connection = example
        ? airportModel()
        : hosted
          ? undefined
          : await providers.connect(provider, modelId);
      const admitted = hosted && !example ? hosted.begin(state) : null;
      try {
        await mkdir(path(id), { mode: 0o700 });
        append(state, {
          type: "claim",
          id: "claim",
          time,
          place,
          title,
          detail: "",
          actor: "user",
        });
        const reader = sources(id);
        for (const file of files) {
          signal.throwIfAborted();
          const source = await reader.upload(file, signal);
          const event = registerSource(
            state,
            "claim",
            source,
            "e" + state.events.length,
          );
          if (!source.text && !source.mime.startsWith("image/"))
            append(state, {
              type: "gap",
              title: "No readable text in " + file.name,
              parent: event.id,
              detail:
                "Check the saved original. For scanned pages, submit an image.",
            });
          if (source.mime.startsWith("image/")) event.status = "unread";
        }
        signal.throwIfAborted();
        state.intake = true;
        return launch(state, "Intake", connection, false, admitted);
      } catch (error) {
        admitted?.release({ cancelIntake: true });
        await rm(path(id), { recursive: true, force: true });
        throw error;
      }
    },
    watch(id, send, start) {
      if (start && tickets.get(id) === start) {
        tickets.delete(id);
        launch(current(id), undefined, undefined, true);
      }
      const session = sessions.get(id);
      session?.watchers.add(send);
      send(snapshot(current(id)));
      return () => {
        if (
          session?.watchers.delete(send) &&
          !session.watchers.size &&
          sessions.get(id) === session
        )
          void pause(session);
      };
    },
    ids: store.ids,
    exportCase(id) {
      const state = store.load(id);
      const files = [];
      for (const [event, doc] of Object.entries(state.documents)) {
        for (const [key, name] of [
          [doc.key, event],
          [doc.direct?.key, event + "-direct"],
        ]) {
          if (key)
            files.push({ name: name + "." + key.split(".").at(-1), key });
        }
      }
      return { state: snapshot(state), files };
    },
    originalByKey: (id, key) => sources(id).original(key),
    get: (id) => snapshot(current(id)),
    busy: () => sessions.size > 0,
    idle: (id) => sessions.get(id)?.task ?? snapshot(current(id)),
    list: () =>
      store.list(thumbnail).map((c) => ({
        ...c,
        status:
          c.status === "running" && !sessions.has(c.id) ? "paused" : c.status,
      })),
    async original(id, eventId) {
      const state = current(id);
      const doc = state.documents[eventId];
      if (!doc?.key) throw new PublicError("No saved original");
      return sources(state.id).original(doc.key);
    },
    async act(id, { action, target = "claim", text, budget }) {
      const state = current(id),
        session = sessions.get(id);
      if (state.provider === "chatgpt")
        throw new PublicError("This investigation is read-only.");
      const item = node(state, target);
      if (action === "pause") {
        tickets.delete(id);
        return session ? pause(session) : snapshot(state);
      }
      if (action === "resume" && (session || state.status === "done"))
        throw new PublicError("This case is not paused.");
      if (action === "resume" && !session) {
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
      }
      if (
        state.status === "paused" ||
        (session && (session.pausing || !session.pi))
      )
        throw new PublicError("Resume the investigation first.");
      if (action === "pursue") {
        if (item.type !== "lead" || item.status !== "open")
          throw new PublicError("Choose an open lead.");
        item.status = "pursued";
        text = "Pursue " + item.title;
      }
      if (action === "stop") revise(state, target, "stopped");
      if (!["message", "stop", "pursue"].includes(action))
        throw new PublicError("Unknown action");
      const references =
        action === "message" ? resolveReferences(state.events, text) : [];
      const lastUser = state.events.findLast((e) => e.actor === "user");
      // Another question can arrive before the first one has even been classified.
      const steering =
        session && (lastUser?.type !== "message" || lastUser.duringRun);
      const event = append(state, {
        parent: target,
        type:
          action === "message"
            ? "message"
            : action === "stop"
              ? "stop"
              : "instruction",
        actor: "user",
        ...(steering && action === "message" ? { duringRun: true } : {}),
        title: text || "Stop " + item.title,
        ...(references.length ? { references } : {}),
        detail: "",
      });
      if (!session) return launch(state, JSON.stringify(event));
      session.save();
      await session.pi.submit(JSON.stringify(event), true);
      return snapshot(state);
    },
    async remove(id) {
      const state = current(id);
      if (sessions.has(id)) await pause(sessions.get(id));
      await rm(path(state.id), { recursive: true, force: true });
      tickets.delete(id);
      store.drop(state.id);
    },
    async close() {
      if (closed) return;
      closed = true;
      await Promise.all([...sessions.values()].map(pause));
      store.close();
    },
  };
}
