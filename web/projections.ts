import type { InvestigationEvent } from "../domain/events.ts";
import type { View } from "./workbench.ts";
import type { Translate } from "./panel-search.ts";
import type { Card } from "./events.ts";
import { isObservation } from "../domain/premises.ts";
import { term } from "./check-target.ts";
import { sourcedAssertions, knowledge } from "../domain/knowledge.ts";
import { assessment } from "../projections/assessment.ts";
import { eventTitle, eventCard } from "./events.ts";
import { colourPaths } from "../prototype/colour-paths.ts";

type Assessment = ReturnType<typeof assessment>;
type Row = {
  label: string;
  text: string;
  ids: string[];
  fields?: (string | undefined)[];
};

// The canvas needs a tree. Place shared premises once, beneath the first
// conclusion that cites them. Keep every other citation as an additional graph edge.
export function evidenceCards(
  events: InvestigationEvent[],
  t: Translate = (s) => s,
  view = assessment(events),
) {
  const { verdict, findings, unresolved, current } = view;
  const root = verdict ?? events[0];
  const { index } = view;
  const observations = current.filter(isObservation);
  const sources = new Set(
    observations
      .map((e) => index.get(e.parent))
      .filter((e) => e?.type === "source"),
  );
  const rows = [
    root,
    ...findings,
    ...unresolved.filter((e) => e.type === "gap"),
    ...sourcedAssertions(current),
    ...observations,
    ...sources,
  ];
  const ordinal = new Map(events.map((e, i) => [e.id, i + 1]));
  const cards: Record<string, Card> = Object.create(null);
  const parents = new Map<string, Set<string>>();
  for (const e of rows) cards[e.id] = eventCard(e, ordinal.get(e.id)!, t);
  // Allocate shared premises to the verdict's branch before detached findings.
  const ordered = new Set([root]);
  for (const item of ordered) {
    for (const id of item.links ?? [])
      if (cards[id]) ordered.add(index.get(id)!);
  }
  for (const e of rows) ordered.add(e);
  for (const e of ordered) {
    if (e.type === "source") continue;
    const premises = isObservation(e) ? [e.parent] : (e.links ?? []);
    for (const id of premises) {
      if (!cards[id]) continue;
      if (!parents.has(id)) parents.set(id, new Set());
      parents.get(id)!.add(e.id);
    }
  }
  // Collect stances along *every* evidence path before choosing layout
  // parents. Two findings may disagree about a single observation.
  colourPaths(cards, root.id, (_: Card, id: string) => {
    const cited = new Set<string>();
    const pending = [...(index.get(id)!.links ?? [])];
    while (pending.length) {
      const next = pending.pop()!;
      if (cited.has(next) || !cards[next]) continue;
      const item = index.get(next)!;
      if (item.type !== "finding") cited.add(next);
      if (isObservation(item)) pending.push(item.parent);
      else if (item.type === "assertion") pending.push(...item.links);
    }
    return cited;
  });
  for (const [id, card] of Object.entries(cards)) {
    const event = index.get(id)!;
    card.tier =
      id === root.id
        ? 0
        : event.type === "source"
          ? 4
          : isObservation(event)
            ? 3
            : event.type === "assertion"
              ? 2
              : 1;
    if (id === root.id) continue;
    const [parent, ...otherParents] = parents.get(id) ?? [];
    if (otherParents.length) card.otherParents = otherParents;
    card.parent = parent ?? root.id;
    card.detached = Boolean(verdict && !parent);
    card.edgeLabel =
      card.edgeStance === undefined ? card.assessment : t(card.edgeStance);
  }
  return cards;
}

export function categories(state: View, t: Translate, view: Assessment) {
  const { assertions, entities, matches } = knowledge(state, view);
  const { current, findings, unresolved } = view;
  const documents = current.filter((e) => e.type === "source");
  const comparisons: Record<string, string> = {
    candidate: "Possible match",
    duplicate: "Possible repetition",
    conflict: "Possible conflict",
  };
  const byId = view.index;
  const item = (e: InvestigationEvent) => ({
    label: e.frame ? term(e.frame, t) : t("Source"),
    text: eventTitle(e, t),
    ids: [e.id],
    fields: [e.url, ...Object.values(e.roles ?? {})],
  });
  const group = (role: string) => {
    if (role === "subject") return "Subjects";
    if (role === "object") return "Objects";
    return ["speaker", "participants", "location"].includes(role)
      ? "Entities"
      : "Mentions";
  };
  const mentions = (key: string): [string, Row[]] => [
    key,
    entities
      .filter((e) => group(e.role) === key)
      .map((e) => ({
        label: term(e.role, t),
        text: e.label,
        ids: e.assertions,
      })),
  ];
  const groups: [string, Row[]][] = [
    mentions("Subjects"),
    mentions("Objects"),
    mentions("Entities"),
    ["Events", assertions.filter((e) => e.frame === "event").map(item)],
    ["Documents", documents.map(item)],
    ["Assertions", assertions.filter((e) => e.frame !== "event").map(item)],
    ["Findings", findings.map((e) => ({ ...item(e), label: t("Finding") }))],
    [
      "Gaps",
      unresolved
        .filter((e) => e.type === "gap")
        .map((e) => ({ ...item(e), label: t("Gap") })),
    ],
    mentions("Mentions"),
    [
      "Compare assertions",
      matches.map((m) => ({
        label: t(comparisons[m.kind]),
        text: [m.left, m.right].map((id) => byId.get(id)!.title).join(" · "),
        ids: [m.left, m.right],
      })),
    ],
  ];
  return groups.filter(([, rows]) => rows.length);
}
