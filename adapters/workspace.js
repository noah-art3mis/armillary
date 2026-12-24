import { investigator } from "../application/investigator.js";
import * as publicationPolicy from "./research/publication.js";
import * as diagnostics from "../diagnostics.js";

import { defaultModel } from "./openrouter/catalog.js";
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { openStore } from "./sqlite/investigations.js";
import { airportModel, airportResearch, claim } from "../fixtures/airport.js";
import { createResearch } from "./research/index.js";

import { createCases } from "../application/cases.js";
import { runtime } from "./pi/investigator.js";
import { providerFailure } from "./openrouter/failure.js";

function runFailure(session, stage, error) {
  const { providerStatus, state } = session;
  const [code, recovery] =
    error?.code === "provider_auth"
      ? ["provider_auth", "reconnect"]
      : providerFailure(providerStatus);
  const guest = state.funding?.openrouter === "guest";
  return diagnostics.incident(
    providerStatus >= 400 ? "model" : stage,
    error,
    code,
    guest && code !== "internal" ? "wait" : recovery,
  );
}

export function openCases({
  dir,
  defer = false,
  providers,
  research = createResearch,
  hosted,
  apiKey,
}) {
  const path = (id) => join(dir, id);
  const sources = (id) => research({ dir: path(id), apiKey });

  const connect = (state) =>
    state.provider === "airport"
      ? airportModel()
      : providers.connect(state.provider, state.modelId);
  return createCases({
    publicationPolicy,
    store: openStore(dir),
    defer,
    assets: {
      sources,
      allocate: (id) => mkdir(path(id), { mode: 0o700 }),
      remove: (id) => rm(path(id), { recursive: true, force: true }),
    },
    diagnostics: { ...diagnostics, runFailure },
    settings(provider) {
      if (provider === "airport") return { exampleTitle: claim };
      return {
        readOnly: provider === "chatgpt",
        modelId: provider === "openrouter" ? defaultModel : undefined,
        searchProvider: "exa",
      };
    },
    prepare: (state) => (hosted ? undefined : connect(state)),
    checkSession: hosted?.checkSession,
    onIdle: hosted?.onIdle,
    admit(state) {
      const example = state.provider === "airport";
      const account = hosted && !example ? hosted.begin(state) : null;
      return {
        metered: state.provider === "openrouter",
        connect: () => (account ? account.connect() : connect(state)),
        research: () =>
          example
            ? airportResearch(sources(state.id))
            : account
              ? account.research(path(state.id))
              : sources(state.id),
        release: account?.release,
        blocked: account?.blocked,
      };
    },
    openInvestigator(session, connection) {
      session.review = connection.review;
      return runtime(investigator(session), connection, path(session.state.id));
    },
  });
}
