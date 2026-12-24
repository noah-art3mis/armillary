import { partition } from "./history.js";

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

export function sourcedAssertions(current) {
  const observations = new Map(),
    assertions = [];
  for (const e of current) {
    if (e.type === "observation") observations.set(e.id, e.parent);
    if (e.type !== "assertion" || !e.links.every((id) => observations.has(id)))
      continue;
    const sources = new Set(e.links.map((id) => observations.get(id)));
    assertions.push({ ...e, sources: [...sources] });
  }
  return assertions;
}

function measurementValue({ frame, roles }) {
  if (
    frame === "measurement" &&
    roles.unit &&
    roles.period &&
    roles.measure &&
    /^-?\d+(?:\.\d+)?$/u.test(roles.value)
  )
    return String(Number(roles.value));
}

function contrast(a) {
  if (a.missing.length) return [];
  const { polarity } = a.roles;
  return [
    polarity === "positive" || polarity === "negative" ? polarity : "",
    measurementValue(a),
  ];
}

function difference(a, b) {
  const [polarityA, valueA] = contrast(a);
  const [polarityB, valueB] = contrast(b);
  if (polarityA && polarityB && polarityA !== polarityB) return "conflict";
  if (valueA !== undefined && valueB !== undefined && valueA !== valueB)
    return "conflict";
  return "candidate";
}

function signature(a, scope) {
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

function assertionGroups() {
  const exact = new Map(),
    byScope = new Map();
  return {
    get(a) {
      return {
        duplicate: exact.get(signature(a, false)),
        variants: byScope.get(signature(a, true)),
      };
    },
    add(a) {
      const statement = signature(a, false);
      if (!exact.has(statement)) exact.set(statement, a);
      const scope = signature(a, true);
      if (!scope) return;
      if (!byScope.has(scope)) byScope.set(scope, new Map());
      const variants = byScope.get(scope);
      // Numeric equivalents and repeated reports need only one representative
      // for detecting a disagreement. Exact statements are indexed separately.
      const variant = JSON.stringify(contrast(a));
      if (!variants.has(variant)) variants.set(variant, a);
    },
  };
}

export function knowledge({ events }, view = partition(events)) {
  const assertions = sourcedAssertions(view.current);
  const mentions = new Map(),
    groups = assertionGroups(),
    matches = [];
  for (const a of assertions) {
    for (const [role, label] of Object.entries(a.roles)) {
      if (!indexed.has(role)) continue;
      const id = JSON.stringify([role, label]);
      if (!mentions.has(id))
        mentions.set(id, { id, role, label, assertions: [] });
      mentions.get(id).assertions.push(a.id);
    }
    const { duplicate, variants } = groups.get(a);
    const previous = duplicate ?? variants?.values().next().value;
    if (previous)
      matches.push({
        left: previous.id,
        right: a.id,
        kind: duplicate ? "duplicate" : difference(previous, a),
      });
    groups.add(a);
  }
  return { assertions, entities: [...mentions.values()], matches };
}

// Search the already owner-scoped store without sending its full records to
// the investigator. Retrieving a match still requires an explicit prior lookup.
export function priorMatches(events, query) {
  const needle = query.toLowerCase().trim();
  function relevant(a) {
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
  return (prior) => {
    const assertionIds = [],
      comparisons = [];
    for (const a of sourcedAssertions(partition(prior).current)) {
      const { duplicate, variants } = current.get(a);
      if (variants || relevant(a)) assertionIds.push(a.id);
      if (!variants) continue;
      const matches = [];
      if (duplicate) matches.push([duplicate, "duplicate"]);
      for (const match of variants.values())
        if (difference(match, a) === "conflict")
          matches.push([match, "conflict"]);
      if (!matches.length)
        matches.push([variants.values().next().value, "candidate"]);
      for (const [match, kind] of matches)
        comparisons.push({ current: match.id, previous: a.id, kind });
    }
    return { assertionIds, comparisons };
  };
}
