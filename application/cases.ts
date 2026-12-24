import { caseRuns } from "./runs.ts";
import { dialogue } from "../domain/conversation.ts";
import type {
  CaseDependencies,
  Action,
  Submission,
  Session,
  Admission,
  Connection,
  PublicationPolicy,
  Summary,
} from "./session.ts";

import type {
  Investigation,
  InvestigationEvent as Event,
} from "../domain/events.ts";
import { priorMatches } from "../domain/knowledge.ts";
import { PublicError } from "../domain/rejection.ts";
import { canSteer } from "./run.ts";
import { resolveReferences } from "../domain/references.ts";
import { append, node, revise } from "../domain/investigation.ts";
import { registerSource } from "./sources.ts";
import { snapshot as project } from "../projections/snapshot.ts";
import { totalCost, canSpend } from "../domain/spending.ts";

function beforeCutoff(
  events: Event[],
  cutoff: string | undefined,
  { tooLate }: PublicationPolicy,
) {
  if (!cutoff) return events;
  const excluded = new Set<string | undefined>();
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
] as const;
function priorIndex(
  events: Event[],
  cutoff: string | undefined,
  policy: PublicationPolicy,
) {
  return beforeCutoff(events, cutoff, policy)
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
      ...(e.type === "source" && policy.publication(e.publishedDate, cutoff)),
    }));
}

// Store reads and writes are synchronous. Assets own the original files.
// Admission reserves resources until release, including failed intake.
// An investigator runs saved input, accepts steering and closes on pause.
export function createCases<C extends Connection>({
  publicationPolicy,
  store,
  assets,
  settings,
  prepare,
  admit,
  checkSession,
  onIdle,
  openInvestigator,
  diagnostics,
  defer = false,
}: CaseDependencies<C>) {
  const runs = caseRuns({
    store,
    admit,
    checkSession,
    onIdle,
    openInvestigator,
    diagnostics,
    defer,
    snapshot,
    makeSession,
  });
  const { current, launch } = runs;
  const sources = assets.sources;

  const readOnly = (state: Investigation) => settings(state.provider).readOnly;
  function snapshot(state: Investigation) {
    const data = project(state);
    if (readOnly(state)) data.readOnly = true;
    return data;
  }
  function makeSession(state: Investigation, account: Admission<C>): Session {
    const { id } = state;
    const controller = new AbortController();
    const session: Session = {
      diagnostics,
      watchers: new Set(),
      state,
      signal: controller.signal,
      controller,
      metered: account.metered,
      research: account.research(),
      async copy(caseId, sourceId) {
        const prior = current(caseId);
        const doc = prior.documents[sourceId];
        if (!doc?.key) throw new PublicError("Select an archived source.");
        const dates = publicationPolicy.verifyPublication(
          publicationPolicy.publication(
            doc.publishedDate,
            state.endPublishedDate,
          ),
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
        const eligible = (c: Summary) =>
          c.id !== id &&
          !settings(c.provider).exampleTitle &&
          !settings(state.provider).exampleTitle;
        if (caseId) {
          if (
            !store
              .list()
              .filter(eligible)
              .some((c) => c.id === caseId)
          )
            throw new PublicError("Previous case not found");
          const { title, events } = current(caseId);
          return [
            {
              id: caseId,
              title,
              events: priorIndex(
                events,
                state.endPublishedDate,
                publicationPolicy,
              ),
            },
          ];
        }
        return store
          .histories(id)
          .filter(eligible)
          .flatMap<Summary>(({ events, ...summary }) => {
            const graph = matches(
              beforeCutoff(events, state.endPublishedDate, publicationPolicy),
            );
            if (graph.assertionIds.length) return [{ ...summary, ...graph }];
            return summary.title.toLowerCase().includes(query.toLowerCase())
              ? [summary]
              : [];
          });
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
            diagnostics.incident("notify", error);
          }
        }
      },
      canSpend(amount) {
        return canSpend(state, amount);
      },
    };
    return session;
  }
  return {
    async create(
      {
        provider,
        modelId = settings(provider).modelId,
        funding,
        sampleId,
        searchProvider = settings(provider).searchProvider,
        text = "",
        files = [],
        budget,
        time,
        place,
        endPublishedDate,
      }: Submission,
      signal = new AbortController().signal,
    ) {
      const id = crypto.randomUUID();
      const example = settings(provider).exampleTitle;
      const title = example
        ? example
        : text.trim() || files.map((f) => f.name).join(", ");
      const state: Investigation = {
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
      return runs.intake(id, async () => {
        const connection = await prepare?.(state);
        runs.writable(id);
        const admitted = defer ? undefined : admit(state);
        try {
          await assets.allocate(id);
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
          return launch(state, "Intake", { connection, admitted });
        } catch (error) {
          try {
            await admitted?.release?.({ cancelIntake: true });
          } finally {
            await assets.remove(id);
          }
          throw error;
        }
      });
    },
    watch: runs.watch,
    ids: store.ids,
    titles: store.titles,
    exportCase(id: string) {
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
    originalByKey: (id: string, key: string) => sources(id).original(key),
    get: (id: string) => snapshot(current(id)),
    busy: runs.busy,
    idle: (id: string) => runs.active(id)?.task ?? snapshot(current(id)),
    list: () =>
      store.list({ includeGraphs: true }).map((c) => ({
        ...c,
        status:
          c.status === "running" && !runs.active(c.id) ? "paused" : c.status,
      })),
    async original(id: string, eventId: string) {
      const state = current(id);
      const doc = state.documents[eventId];
      if (!doc?.key) throw new PublicError("No saved original");
      return sources(state.id).original(doc.key);
    },
    async act(id: string, { action, target = "claim", text, budget }: Action) {
      runs.writable(id);
      const state = current(id),
        session = runs.active(id);
      if (readOnly(state))
        throw new PublicError("This investigation is read-only.");
      const item = node(state, target);
      if (action === "pause") return runs.pause(state);
      if (action === "resume") return runs.resume(state, budget);
      if (state.status === "paused" || (session && !canSteer(session)))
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
        action === "message" ? resolveReferences(state.events, text!) : [];
      const steering = session && dialogue(state.events).steering;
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
      await session.investigator!.steer(JSON.stringify(event));
      return snapshot(state);
    },
    async remove(id: string) {
      const state = current(id);
      return runs.remove(id, async () => {
        await assets.remove(state.id);
        store.drop(state.id);
      });
    },
    close: runs.close,
  };
}
