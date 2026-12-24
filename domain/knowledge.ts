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

export function sourcedAssertions(current: Event[]) {
  const observations = new Map<string, string>(),
    assertions = [];
  for (const e of current) {
    if (e.type === "observation") observations.set(e.id, e.parent);
    if (e.type !== "assertion" || !e.links.every((id) => observations.has(id)))
      continue;
    const sources = new Set(e.links.map((id) => observations.get(id)!));
    assertions.push({ ...e, sources: [...sources] });
  }
  return assertions;
}

function measurementValue({ frame, roles }: Assertion) {
  if (
    frame === "measurement" &&
    roles.unit &&
    roles.period &&
    roles.measure &&
    /^-?\d+(?:\.\d+)?$/u.test(roles.value)
  )
    return String(Number(roles.value));
}

function contrast(a: Assertion) {
  if (a.missing.length) return [];
  const { polarity } = a.roles;
  return [
    polarity === "positive" || polarity === "negative" ? polarity : "",
    measurementValue(a),
  ];
}

function difference(a: Assertion, b: Assertion) {
  const [polarityA, valueA] = contrast(a);
  const [polarityB, valueB] = contrast(b);
  if (polarityA && polarityB && polarityA !== polarityB) return "conflict";
  if (valueA !== undefined && valueB !== undefined && valueA !== valueB)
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

type Scope = {
  variants: Map<string, Event<"assertion">>;
  byRole: Map<string, Event<"assertion">>[];
};
function assertionGroups() {
  const exact = new Map<string | undefined, Event<"assertion">>(),
    byScope = new Map<string | undefined, Scope>();
  return {
    get(a: Event<"assertion">) {
      return {
        duplicate: exact.get(signature(a, false)),
        scope: byScope.get(signature(a, true)),
      };
    },
    add(a: Event<"assertion">) {
      const statement = signature(a, false);
      if (!exact.has(statement)) exact.set(statement, a);
      const scope = signature(a, true);
      if (!scope) return;
      if (!byScope.has(scope)) {
        byScope.set(scope, {
          variants: new Map(),
          byRole: [new Map(), new Map()],
        });
      }
      const { variants, byRole } = byScope.get(scope)!;
      const values = contrast(a);
      // Numeric equivalents and repeated reports need only one representative
      // for detecting a disagreement. Exact statements are indexed separately.
      const variant = JSON.stringify(values);
      if (!variants.has(variant)) variants.set(variant, a);
      for (const [i, value] of values.entries()) {
        if (value && !byRole[i].has(value)) byRole[i].set(value, a);
      }
    },
  };
}

function conflictingAssertion(a: Assertion, scope?: Scope) {
  if (!scope) return;
  for (const [i, value] of contrast(a).entries()) {
    if (!value) continue;
    for (const [other, assertion] of scope.byRole[i]) {
      if (other !== value) return assertion;
    }
  }
}

export function knowledge(
  { events }: { events: Event[] },
  view = partition(events),
) {
  const assertions = sourcedAssertions(view.current);
  const mentions = new Map<
      string,
      { id: string; role: string; label: string; assertions: string[] }
    >(),
    groups = assertionGroups(),
    matches = [];
  for (const a of assertions) {
    for (const [role, label] of Object.entries(a.roles)) {
      if (!indexed.has(role)) continue;
      const id = JSON.stringify([role, label]);
      if (!mentions.has(id))
        mentions.set(id, { id, role, label, assertions: [] });
      mentions.get(id)!.assertions.push(a.id);
    }
    const { duplicate, scope } = groups.get(a);
    const conflict = duplicate ? undefined : conflictingAssertion(a, scope);
    const previous =
      duplicate ?? conflict ?? scope?.variants.values().next().value;
    if (previous)
      matches.push({
        left: previous.id,
        right: a.id,
        kind: duplicate ? "duplicate" : conflict ? "conflict" : "candidate",
      });
    groups.add(a);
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
  const current = assertionGroups();
  for (const a of sourcedAssertions(partition(events).current)) {
    if (relevant(a)) current.add(a);
  }
  return (prior: Event[]) => {
    const assertionIds = [],
      comparisons = [];
    for (const a of sourcedAssertions(partition(prior).current)) {
      const { duplicate, scope } = current.get(a);
      if (scope || relevant(a)) assertionIds.push(a.id);
      if (!scope) continue;
      const { variants } = scope;
      const matches: [Event<"assertion">, string][] = [];
      if (duplicate) matches.push([duplicate, "duplicate"]);
      for (const match of variants.values())
        if (difference(match, a) === "conflict")
          matches.push([match, "conflict"]);
      if (!matches.length)
        matches.push([variants.values().next().value!, "candidate"]);
      for (const [match, kind] of matches)
        comparisons.push({ current: match.id, previous: a.id, kind });
    }
    return { assertionIds, comparisons };
  };
}
