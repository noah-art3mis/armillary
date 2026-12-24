import type { Session } from "../application/session.ts";
import type { Investigation } from "../domain/events.ts";
import type { PiConnection } from "./pi/investigator.ts";
import type { createProviders } from "./openrouter/index.ts";
import type { fundingPolicy } from "../hosted/providers.ts";
import { investigator } from "../application/investigator.ts";
import * as publicationPolicy from "./research/publication.ts";
import * as diagnostics from "../diagnostics.ts";

import { defaultModel } from "./openrouter/catalog.ts";
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { findChecks } from "./sqlite/claim-checks.ts";
import { openStore } from "./sqlite/investigations.ts";
import { airportModel, airportResearch, claim } from "../fixtures/airport.ts";
import { createResearch } from "./research/index.ts";

import { createCases } from "../application/cases.ts";
import { runtime } from "./pi/investigator.ts";
import { providerFailure } from "./openrouter/failure.ts";

function runFailure(session: Session, stage: string, error: unknown) {
  const { providerStatus, state } = session;
  const [code, recovery] =
    (error as { code?: string })?.code === "provider_auth"
      ? ["provider_auth", "reconnect"]
      : providerFailure(providerStatus);
  const guest = state.funding?.openrouter === "guest";
  return diagnostics.incident(
    providerStatus! >= 400 ? "model" : stage,
    error,
    code,
    guest && code !== "internal" ? "wait" : recovery,
  );
}

export function openCases({
  dir,
  defer = false,
  claimIndex,
  providers,
  research = createResearch,
  hosted,
  checkSession,
  apiKey,
}: {
  dir: string;
  defer?: boolean;
  claimIndex?: string;
  providers?: Awaited<ReturnType<typeof createProviders>>;
  research?: typeof createResearch;
  hosted?: ReturnType<typeof fundingPolicy>;
  checkSession?: (provider: string) => void;
  apiKey?: string;
}) {
  const path = (id: string) => join(dir, id);
  const sources = (id: string) => research({ dir: path(id), apiKey });

  const connect = (state: Investigation) =>
    state.provider === "airport"
      ? airportModel()
      : providers!.connect(state.provider, state.modelId);
  return createCases<PiConnection>({
    publicationPolicy,
    matchClaims: claimIndex
      ? (query) => findChecks(claimIndex, query)
      : undefined,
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
    prepare(state) {
      if (hosted) return;
      checkSession?.(state.provider);
      return connect(state);
    },
    checkSession: hosted?.checkSession ?? checkSession,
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
