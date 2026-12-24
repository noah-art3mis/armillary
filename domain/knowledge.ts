import type { InvestigationEvent as Event, Assertion } from "./events.ts";
import { partition } from "./history.ts";

// Project the private event history on demand. Grouping mentions by role and
// spelling does not assign real-world identities or merge their evidence.
const indexed = new Set([
  "subject",
  "object",
  "speaker",
  "participants",
  "time",
  "location",
  "measure",
  "population",
  "period",
  "comparisonPeriod",
  "term",
  "category",
]);

export function activeAssertions(events: Event[]) {
  const observations = new Map<string, string>(),
    assertions = [];
  for (const e of partition(events).current) {
    if (e.type === "observation") observations.set(e.id, e.parent);
    if (e.type !== "assertion" || !e.links.every((id) => observations.has(id)))
      continue;
    const sources = new Set(e.links.map((id) => observations.get(id)!));
    assertions.push({ ...e, sources: [...sources] });
  }
  return assertions;
}

function difference(a: Assertion, b: Assertion) {
  if (a.missing.length || b.missing.length) return "candidate";
  const x = a.roles,
    y = b.roles;
  if ([x.polarity, y.polarity].sort().join(",") === "negative,positive")
    return "conflict";
  if (
    a.frame === "measurement" &&
    x.unit &&
    x.period &&
    x.measure &&
    [x.value, y.value].every((v) => /^-?\d+(?:\.\d+)?$/u.test(v)) &&
    Number(x.value) !== Number(y.value)
  )
    return "conflict";
  return "candidate";
}

function signature(a: Assertion, scope: boolean) {
  const {
    subject,
    predicate,
    property,
    measure,
    term,
    content,
    cause,
    effect,
  } = a.roles;
  if (
    scope &&
    !(
      (subject && (predicate || property)) ||
      measure ||
      term ||
      content ||
      (cause && effect)
    )
  )
    return;
  const roles = Object.keys(a.roles)
    .sort()
    .filter(
      (role) =>
        !scope ||
        (role !== "polarity" &&
          !(a.frame === "measurement" && role === "value")),
    );
  return JSON.stringify([
    a.frame,
    roles.map((role) => [role, a.roles[role]]),
    [...a.missing].sort(),
    scope ? null : a.title,
  ]);
}

export function knowledge({ events }: { events: Event[] }) {
  const assertions = activeAssertions(events);
  const mentions = new Map<
      string,
      { id: string; role: string; label: string; assertions: string[] }
    >(),
    exact = new Map<string, Event<"assertion">>(),
    scope = new Map<string, Event<"assertion">>(),
    matches = [];
  for (const a of assertions) {
    for (const [role, label] of Object.entries(a.roles)) {
      if (!indexed.has(role)) continue;
      const id = JSON.stringify([role, label]);
      if (!mentions.has(id))
        mentions.set(id, { id, role, label, assertions: [] });
      mentions.get(id)!.assertions.push(a.id);
    }
    // Keep a representative per signature so many repeated reports generate
    // a group of links instead of a quadratic clique.
    const statement = signature(a, false)!,
      key = signature(a, true);
    const previous = exact.get(statement) ?? (key ? scope.get(key) : undefined);
    if (previous)
      matches.push({
        left: previous.id,
        right: a.id,
        kind: exact.has(statement) ? "duplicate" : difference(previous, a),
      });
    if (!exact.has(statement)) exact.set(statement, a);
    if (key && !scope.has(key)) scope.set(key, a);
  }
  return { assertions, entities: [...mentions.values()], matches };
}

// Search the already owner-scoped store without sending its full records to
// the investigator. Retrieving a match still requires an explicit prior lookup.
export function priorMatches(events: Event[], query: string) {
  const needle = query.toLowerCase().trim();
  function relevant(a: Assertion) {
    return (
      needle &&
      [a.title, ...Object.values(a.roles)].some((value) =>
        value.toLowerCase().includes(needle),
      )
    );
  }
  const current = new Map<string, Event<"assertion">>();
  for (const a of activeAssertions(events)) {
    const key = signature(a, true);
    if (key && relevant(a)) current.set(key, a);
  }
  return (prior: Event[]) => {
    const assertionIds = [],
      comparisons = [];
    for (const a of activeAssertions(prior)) {
      const match = current.get(signature(a, true)!);
      if (match || relevant(a)) assertionIds.push(a.id);
      if (match)
        comparisons.push({
          current: match.id,
          previous: a.id,
          kind:
            signature(match, false) === signature(a, false)
              ? "duplicate"
              : difference(match, a),
        });
    }
    return { assertionIds, comparisons };
  };
}
