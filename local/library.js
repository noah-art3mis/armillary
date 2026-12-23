import {
  publication,
  tooLate,
  verifyPublication,
} from "./research/publication.js";
import { priorMatches } from "./knowledge.js";
import { mapEvents } from "./web/events.js";
import { completion } from "./history.js";
import { defaultModel } from "./catalog.js";
import { resolveReferences } from "./references.js";
import { randomUUID } from "node:crypto";
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { openStore, append, snapshot, node, register } from "./store.js";
import { airportModel, airportResearch, claim } from "./airport.js";
import { createResearch } from "./research/index.js";
import { revise, awaitingIntent } from "./tools.js";
import { runtime } from "./runtime.js";

function beforeCutoff(events, cutoff) {
  if (!cutoff) return events;
  const excluded = new Set();
  return events.filter((e) => {
    if (
      (e.type === "source" && tooLate(e, cutoff)) ||
      excluded.has(e.parent) ||
      e.links?.some((id) => excluded.has(id)) ||
      e.resolves?.some((id) => excluded.has(id)) ||
      e.checks?.some((check) => excluded.has(check.target))
    ) {
      excluded.add(e.id);
      return false;
    }
    return true;
  });
}

const recallFields = [
  "id",
  "title",
  "type",
  "status",
  "quote",
  "url",
  "parent",
  "links",
  "frame",
  "roles",
  "missing",
  "role",
  "material",
  "resolves",
];
function priorIndex(events, cutoff) {
  return beforeCutoff(events, cutoff)
    .filter((e) =>
      [
        "source",
        "finding",
        "gap",
        "passage",
        "observation",
        "assertion",
      ].includes(e.type),
    )
    .map((e) => ({
      ...Object.fromEntries(recallFields.map((key) => [key, e[key]])),
      ...(e.type === "source" && publication(e.publishedDate, cutoff)),
    }));
}

function thumbnail(events) {
  const cards = mapEvents(events, new Set());
  const indexes = new Map(Object.keys(cards).map((id, i) => [id, i]));
  return Object.values(cards).map((c) => [
    indexes.get(c.parent) ?? -1,
    c.kind,
    c.inactive ? null : (c.verdict ?? c.stance ?? null),
  ]);
}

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
        detail: error.message + (error.uncertain ? " Charge unconfirmed." : ""),
        cost: error.cost ?? 0,
      });
    }
    save();
  }
}
export function library({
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
    const { id } = state;
    const account =
      hosted && state.provider !== "airport"
        ? (admitted ?? hosted.begin(state))
        : null;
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
        if (!doc?.key) throw Error("Select an archived source.");
        const dates = verifyPublication(
          publication(doc.publishedDate, state.endPublishedDate),
          state.endPublishedDate,
        );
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
          ...dates,
          key: saved.key,
          cost: 0,
          fromCase: prior.id,
          fromSource: sourceId,
        };
      },
      recall({ query, caseId }) {
        // Previous investigations are indexed only within this owner’s store.
        const matches = priorMatches(state.events, query);
        const prior = store
          .list(
            caseId
              ? undefined
              : (events) =>
                  matches(beforeCutoff(events, state.endPublishedDate)),
          )
          .filter(
            (c) =>
              c.id !== id &&
              c.provider !== "airport" &&
              state.provider !== "airport",
          );
        if (caseId) {
          if (!prior.some((c) => c.id === caseId))
            throw Error("Previous case not found");
          const { title, events } = current(caseId);
          return [
            {
              id: caseId,
              title,
              events: priorIndex(events, state.endPublishedDate),
            },
          ];
        }
        return prior.flatMap(({ graph, ...summary }) => {
          if (graph.assertionIds.length) return [{ ...summary, ...graph }];
          return summary.title.toLowerCase().includes(query.toLowerCase())
            ? [summary]
            : [];
        });
      },
      save() {
        state.revision = (state.revision ?? 0) + 1;
        state.cost =
          state.modelCost +
          state.events.reduce((sum, e) => sum + (e.cost ?? 0), 0);
        state.updatedAt = new Date().toISOString();
        store.save(state);
        for (const send of session.watchers) send(snapshot(state));
      },
      canSpend(amount) {
        return (
          state.budget == null ||
          (state.cost < state.budget && state.cost + amount <= state.budget)
        );
      },
    };
    state.status = "running";
    delete state.error;
    session.save();
    sessions.set(id, session);
    session.task = (async () => {
      try {
        connection ??=
          state.provider === "airport"
            ? airportModel()
            : account
              ? await account.connect()
              : await providers.connect(state.provider, state.modelId);
        if (state.intake) {
          await interpretImages(session, connection);
          if (session.pausing || session.exhausted)
            throw Error("Intake paused");
          state.pendingInput.content = JSON.stringify({
            submission: state.events.map((event) => ({
              ...event,
              regions: state.documents[event.id]?.regions,
            })),
          });
          delete state.intake;
          session.save();
        }
        session.pi = await runtime(session, connection, path(id));
        if (!session.pausing) await session.pi.run(state.pendingInput);
        if (awaitingIntent(state)) {
          state.status = "failed";
          state.error =
            "The investigator did not classify your message. Resume to try again.";
        } else state.status = completion(state.events);
      } catch {
        state.status = "failed";
        state.error =
          "Investigation interrupted. Check access to the selected provider and resume.";
      } finally {
        await session.pi?.close();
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
        sessions.delete(id);
        session.save();
      }
      return snapshot(state);
    })().finally(() => {
      account?.release();
      hosted?.onIdle();
    });
    return snapshot(state);
  }
  async function pause(session) {
    session.pausing = true;
    session.controller.abort();
    await session.pi?.close();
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
          const event = register(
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
      if (!doc?.key) throw Error("No saved original");
      return sources(state.id).original(doc.key);
    },
    async act(id, { action, target = "claim", text, budget }) {
      const state = current(id),
        session = sessions.get(id);
      if (state.provider === "chatgpt")
        throw Error("This investigation is read-only.");
      const item = node(state, target);
      if (action === "pause") {
        tickets.delete(id);
        return session ? pause(session) : snapshot(state);
      }
      if (action === "resume" && (session || state.status === "done"))
        throw Error("This case is not paused.");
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
        throw Error("Resume the investigation first.");
      if (action === "pursue") {
        if (item.type !== "lead" || item.status !== "open")
          throw Error("Choose an open lead.");
        item.status = "pursued";
        text = "Pursue " + item.title;
      }
      if (action === "stop") revise(state, target, "stopped");
      if (!["message", "stop", "pursue"].includes(action))
        throw Error("Unknown action");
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
