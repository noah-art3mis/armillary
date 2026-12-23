import { PublicError } from "./rejection.js";
import { classifications } from "./classifications.js";

// Roles name information to look for. Omission alone says nothing about truth.
export const frames = {
  event: [
    "subject",
    "predicate",
    "participants",
    "time",
    "location",
    "outcome",
  ],
  state: ["subject", "property", "value", "period"],
  measurement: ["measure", "value", "unit", "population", "period", "coverage"],
  comparison: [
    "measure",
    "change",
    "unit",
    "baseline",
    "comparisonPeriod",
    "coverage",
  ],
  attribution: ["speaker", "cue", "content", "time", "location"],
  causation: ["cause", "effect", "mechanism", "condition"],
  definition: ["term", "category", "scope"],
  other: [],
};
export const roleNames = [
  ...new Set([
    ...Object.values(frames).flat(),
    "object",
    "polarity",
    "modality",
  ]),
];
export function missingRoles(frame, roles) {
  if (!Object.hasOwn(frames, frame))
    throw new PublicError(
      "Unknown frame. Choose " + Object.keys(frames).join(", ") + ".",
    );
  return frames[frame].filter((key) => !Object.hasOwn(roles, key));
}

const text = { type: "string", minLength: 1 };
export const descriptions = {
  type: "array",
  items: {
    type: "object",
    additionalProperties: false,
    properties: {
      title: text,
      frame: { type: "string", enum: Object.keys(frames) },
      roles: {
        type: "object",
        properties: Object.fromEntries(roleNames.map((role) => [role, text])),
        additionalProperties: false,
      },
    },
    required: ["title", "frame", "roles"],
  },
};
const nonempty = (v) => typeof v === "string" && v.trim();
export function validateAssertion({ title, frame, roles, missing }) {
  if (
    !nonempty(title) ||
    !roles ||
    typeof roles !== "object" ||
    Array.isArray(roles)
  )
    throw new PublicError("Supply a statement and named roles.");
  for (const [role, value] of Object.entries(roles))
    if (!roleNames.includes(role) || !nonempty(value))
      throw new PublicError("Invalid role " + role + ". Omit unknown values.");
  const expected = missingRoles(frame, roles);
  if (
    !Array.isArray(missing) ||
    missing.length !== expected.length ||
    !expected.every((r) => missing.includes(r))
  )
    throw new PublicError("Missing roles do not match the supplied frame.");
}

export function describe(values, observations) {
  if (!Array.isArray(values) || !values.length)
    throw new PublicError("Supply assertions for the selected observation.");
  const digits = (text) => text.match(/\p{N}+(?:[.,]\p{N}+)*/gu) ?? [];
  const available = new Set(observations.flatMap((e) => digits(e.quote)));
  return values.map(({ title, frame, roles }) => {
    const data = {
      title,
      frame,
      roles,
      missing: missingRoles(frame, roles ?? {}),
    };
    validateAssertion(data);
    // A literal check catches invented figures. Arithmetic and contextual dates
    // belong in a finding with premises, not in an extract.
    for (const value of [title, ...Object.values(roles)]) {
      for (const n of digits(value))
        if (!available.has(n))
          throw new PublicError(
            "Number " +
              n +
              " is absent from the observation. Preserve the source figures and put calculations or external context in a finding.",
          );
    }
    return data;
  });
}

// Scope is a reading of the submission itself. Roles added from subsequent
// research must appear as checks with provenance, never as original wording.
export function scopeStatements(values, claim) {
  const scopes = describe(values, [{ quote: claim }]);
  return scopes.map(({ title, frame, roles }) => {
    if (roles.change || roles.comparisonPeriod || roles.baseline)
      frame = "comparison";
    const words = claim.toLowerCase();
    const explicit = Object.fromEntries(
      Object.entries(roles).filter(([, value]) =>
        words.includes(value.trim().toLowerCase()),
      ),
    );
    return {
      title,
      frame,
      roles: explicit,
      missing: missingRoles(frame, explicit),
    };
  });
}

export function openGaps(events) {
  const gaps = new Map();
  for (const event of events) {
    if (["stopped", "outdated"].includes(event.status)) continue;
    if (event.type === "gap") gaps.set(event.id, event);
    if (event.type === "finding")
      for (const id of event.resolves ?? []) gaps.delete(id);
  }
  return gaps;
}

export const checkStates = [
  "contextualized",
  "ambiguous",
  "disputed",
  "inapplicable",
  "immaterial",
  "unspecified",
];
export const checksSchema = {
  type: "array",
  items: {
    type: "object",
    properties: {
      target: text,
      role: { type: "string", enum: roleNames },
      status: { type: "string", enum: checkStates },
      reason: text,
      value: text,
    },
    required: ["target", "role", "status", "reason"],
    additionalProperties: false,
  },
};

function active(e) {
  return (
    e &&
    !["failed", "outdated", "stopped", "interrupted", "pending"].includes(
      e.status,
    )
  );
}

function dependsOnMissing(target, role) {
  return (
    active(target) &&
    ((target.type === "assertion" && target.missing.includes(role)) ||
      (target.type === "question" &&
        target.scopes?.some((s) => s.missing.includes(role))))
  );
}

// Only use premises reachable from this decision. An unrelated finding
// elsewhere in the history cannot settle a comparison or resolve a gap.
function premises(byId, links) {
  const result = new Map();
  const pending = [...links];
  while (pending.length) {
    const item = byId.get(pending.pop());
    if (!active(item) || result.has(item.id)) continue;
    result.set(item.id, item);
    if (["finding", "assertion"].includes(item.type))
      for (const link of item.links) pending.push(link);
  }
  return [...result.values()];
}

function checkComparison(events, report, evidence) {
  if (report.classification === "Not Enough Evidence") return;
  const checks = evidence.flatMap((e) => e.checks ?? []);
  for (const question of events) {
    if (question.type !== "question" || !active(question)) continue;
    const missing = new Set(
      (question.scopes ?? [])
        .filter((s) => s.frame === "comparison")
        .flatMap((s) => s.missing),
    );
    for (const role of missing) {
      const decisions = checks.filter(
        (c) => c.target === question.id && c.role === role,
      );
      if (
        decisions.length &&
        decisions.every((c) =>
          ["contextualized", "immaterial", "inapplicable"].includes(c.status),
        )
      )
        missing.delete(role);
    }
    if (missing.size)
      throw new PublicError(
        "Unreviewed comparison roles on " +
          question.id +
          ": " +
          [...missing].join(", ") +
          ". Link findings with checks explaining their values or irrelevance, or link a material gap and use Not Enough Evidence.",
      );
  }
}

export function validateAssessment(events, event) {
  const { type, role, material, resolves, links = [] } = event;
  if (
    !["finding", "report", "gap"].includes(type) &&
    !event.checks &&
    !role &&
    !resolves &&
    material === undefined
  )
    return;
  const byId = new Map(events.map((e) => [e.id, e]));
  if (event.checks !== undefined) {
    if (type !== "finding" || !Array.isArray(event.checks))
      throw new PublicError(
        "Only a finding can carry checks. Omit checks from " +
          type +
          ". For an unresolved comparison, record a gap with material true and link it in a Not Enough Evidence report. Available targets: " +
          events
            .filter((e) => active(e) && e.scopes?.length)
            .map(
              (e) =>
                e.id +
                " (" +
                e.scopes.flatMap((s) => s.missing).join(", ") +
                ")",
            )
            .join("; "),
      );
    for (const check of event.checks) {
      if (
        !checkStates.includes(check.status) ||
        !nonempty(check.reason) ||
        !dependsOnMissing(byId.get(check.target), check.role)
      )
        throw new PublicError(
          "Check a missing role on a current assertion or scoped question, with status and reason.",
        );
      if (check.status === "contextualized" && !nonempty(check.value))
        throw new PublicError(
          "Supply the contextualized value for " + check.role + ".",
        );
    }
  }
  if (
    role !== undefined &&
    (!roleNames.includes(role) || !["gap", "finding"].includes(type))
  )
    throw new PublicError("Use a known role on a gap or finding.");
  if (
    material !== undefined &&
    (type !== "gap" || typeof material !== "boolean")
  )
    throw new PublicError("Only gaps can have a material flag.");
  if (type === "gap" && role) {
    if (!links.some((id) => dependsOnMissing(byId.get(id), role)))
      throw new PublicError(
        "Link the assertion or scoped question missing " + role + ".",
      );
    if (material === undefined)
      throw new PublicError(
        "Specify whether this missing role can change the verdict (material).",
      );
  }
  if (resolves !== undefined) {
    if (type !== "finding" || !Array.isArray(resolves) || !resolves.length)
      throw new PublicError("Only a finding can resolve open gaps.");
    const open = openGaps(events);
    for (const id of resolves) {
      const gap = open.get(id);
      if (!gap || (gap.role && gap.role !== role))
        throw new PublicError(
          "Use an open gap and its matching role: " +
            id +
            " " +
            (gap?.role ?? ""),
        );
      const selection = (e) =>
        JSON.stringify([
          byId.get(e.parent)?.sha256 ?? e.parent,
          e.region,
          e.quote,
        ]);
      const old = new Set(
        premises(byId, gap.links ?? [])
          .filter((e) => e.type === "observation")
          .map(selection),
      );
      if (
        !premises(byId, links).some(
          (e) => e.type === "observation" && !old.has(selection(e)),
        )
      )
        throw new PublicError("Cite additional evidence resolving " + id + ".");
    }
  }
  if (type !== "report") return;
  if (!classifications.includes(event.classification))
    throw new PublicError("Supply classification for this verdict.");
  if (
    event.classification !== "Not Enough Evidence" &&
    !links.some((id) => active(byId.get(id)) && byId.get(id).type === "finding")
  )
    throw new PublicError("A definitive verdict requires a sourced finding.");
  const gaps = openGaps(events);
  for (const gap of gaps.values())
    if (
      gap.material &&
      (!links.includes(gap.id) ||
        event.classification !== "Not Enough Evidence")
    )
      throw new PublicError(
        "Unresolved material gap " +
          gap.id +
          " (" +
          (gap.role ?? gap.title) +
          "). Resolve it with a sourced finding or link it and use Not Enough Evidence.",
      );
  const evidence = premises(byId, links);
  const cited = new Set(evidence.map((e) => e.id));
  for (const finding of events) {
    if (finding.type !== "finding" || !active(finding) || cited.has(finding.id))
      continue;
    const id = finding.resolves?.find((id) => byId.get(id)?.material);
    if (id)
      throw new PublicError(
        "Link resolving finding " +
          finding.id +
          " for material gap " +
          id +
          " directly or through another cited finding.",
      );
  }
  checkComparison(events, event, evidence);
  const closed = links.find(
    (id) => byId.get(id)?.type === "gap" && !gaps.has(id),
  );
  if (closed)
    throw new PublicError(
      "Gap " + closed + " has been resolved. Link the resolving finding.",
    );
}
