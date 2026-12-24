import type {
  Session,
  CaseDependencies,
  Connection,
  Files,
  Summary,
} from "./session.ts";
import type { Investigation } from "../domain/events.ts";
import { searchPrior, priorIndex } from "../domain/prior.ts";
import { PublicError } from "../domain/rejection.ts";
export function caseRecall({
  store,
  matchClaims,
  current,
  settings,
  sources,
  publicationPolicy,
  state,
  research,
  signal,
}: Pick<
  CaseDependencies<Connection>,
  "matchClaims" | "store" | "settings" | "publicationPolicy"
> &
  Pick<Session, "state" | "research" | "signal"> & {
    current(id: string): Investigation;
    sources(id: string): Files;
  }): Pick<Session, "copy" | "recall" | "matchClaims"> {
  const { id } = state;
  if (state.benchmark || state.sampleId) {
    const unavailable = () => {
      throw new PublicError("Previous case not found");
    };
    return {
      recall: ({ caseId }) => (caseId ? unavailable() : []),
      async copy() {
        return unavailable();
      },
    };
  }
  return {
    matchClaims:
      state.endPublishedDate || settings(state.provider).exampleTitle
        ? undefined
        : matchClaims,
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
      const saved = await research.upload(
        {
          name: doc.title,
          type: mime,
          data: bytes.toString("base64"),
        },
        signal,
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
      return searchPrior(
        state,
        query,
        store.histories(id).filter(eligible),
        publicationPolicy,
      );
    },
  };
}
