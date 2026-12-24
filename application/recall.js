import { searchPrior, priorIndex } from "../domain/prior.js";
import { PublicError } from "../domain/rejection.js";
export function caseRecall({
  store,
  current,
  settings,
  sources,
  publicationPolicy,
  state,
  research,
  signal,
}) {
  const { id } = state;
  return {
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
      const prior = (caseId ? store.list() : store.histories(id)).filter(
        (c) =>
          c.id !== id &&
          !settings(c.provider).exampleTitle &&
          !settings(state.provider).exampleTitle,
      );
      if (caseId) {
        if (!prior.some((c) => c.id === caseId))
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
      return searchPrior(state, query, prior, publicationPolicy);
    },
  };
}
