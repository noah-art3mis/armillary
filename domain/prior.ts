import type { InvestigationEvent as Event, Investigation } from "./events.ts";
export type PublicationPolicy = {
  tooLate(event: Event<"source">, cutoff: string): boolean;
  publication(value?: string, cutoff?: string): object;
};
import { reachable } from "./dependencies.ts";
import { priorMatches } from "./knowledge.ts";

function beforeCutoff(
  events: Event[],
  cutoff: string | undefined,
  { tooLate }: PublicationPolicy,
) {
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
] as const;
export function priorIndex(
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

export function searchPrior(
  state: Investigation,
  query: string,
  histories: { title: string; id: string; events: Event[] }[],
  policy: PublicationPolicy,
) {
  const terms = query.toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu);
  if (!terms) return [];
  const matches = priorMatches(state.events, query);
  return histories.flatMap<{ id: string; title: string }>(
    ({ events, ...summary }) => {
      const graph = matches(
        beforeCutoff(events, state.endPublishedDate, policy),
      );
      if (graph.assertionIds.length) return [{ ...summary, ...graph }];
      const words = new Set(
        summary.title.toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu),
      );
      return summary.title.toLowerCase().includes(query.toLowerCase()) ||
        terms.every((term) => words.has(term))
        ? [summary]
        : [];
    },
  );
}
