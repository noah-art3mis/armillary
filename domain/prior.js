import { reachable } from "./dependencies.js";
import { priorMatches } from "./knowledge.js";

function beforeCutoff(events, cutoff, { tooLate }) {
  if (!cutoff) return events;
  const late = events.filter((e) => e.type === "source" && tooLate(e, cutoff));
  if (!late.length) return events;
  const excluded = reachable(
    events,
    late.map((e) => e.id),
  );
  return events.filter((e) => !excluded.has(e.id));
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
export function priorIndex(events, cutoff, policy) {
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

export function searchPrior(state, query, histories, policy) {
  const matches = priorMatches(state.events, query);
  return histories.flatMap(({ events, ...summary }) => {
    const graph = matches(beforeCutoff(events, state.endPublishedDate, policy));
    if (graph.assertionIds.length) return [{ ...summary, ...graph }];
    return summary.title.toLowerCase().includes(query.toLowerCase())
      ? [summary]
      : [];
  });
}
