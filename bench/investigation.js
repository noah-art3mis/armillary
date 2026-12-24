import { readFileSync } from "node:fs";
import { z } from "zod";
import { isObservation, premises } from "../domain/premises.ts";
import { claimDate } from "./averitec.js";
import { partition, restoreHistory } from "../domain/history.ts";

const annotation = z.strictObject({
  report: z.string(),
  scope: z.boolean().optional(),
  questions: z.array(z.array(z.string())).optional(),
  supported: z.record(z.string(), z.boolean()).optional(),
  ignoredGaps: z.array(z.string()).optional(),
});

function trace(byId, report, options) {
  const observations = new Set(),
    findings = new Set();
  for (const event of premises(byId, report.links, options)) {
    if (isObservation(event)) observations.add(event.id);
    if (event.type === "finding") findings.add(event.id);
  }
  return { observations, findings };
}

function changes(events, byId) {
  const changes = [];
  let previous,
    requests = [];
  for (const event of events) {
    if (event.actor === "user" && event.type !== "claim" && previous)
      requests.push(event.id);
    if (event.type !== "report") continue;
    if (requests.length) {
      const before = trace(byId, previous, { historical: true }),
        after = trace(byId, event, { historical: true });
      for (const message of requests)
        changes.push({
          message,
          before: previous.id,
          after: event.id,
          addedObservations: [...after.observations].filter(
            (id) => !before.observations.has(id),
          ),
          changed: previous.classification !== event.classification,
        });
    }
    previous = event;
    requests = [];
  }
  return changes;
}

export function evaluate(run, gold, judgment) {
  const { events, status } = restoreHistory(structuredClone(run));
  const claim = events.find((e) => e.type === "claim");
  if (claim.title !== gold.claim) throw Error("Wrong claim");
  const { verdict: report, investigation, byId } = partition(events);
  const result = {
    status,
    report: report?.id,
    correct:
      status === "done" && report?.classification
        ? report.classification === gold.label
        : null,
    datePreserved: gold.claim_date
      ? claim.time === claimDate(gold.claim_date)
      : null,
    scope: null,
    coverage: null,
    supported: null,
    ignoredGaps: null,
    followups: changes(investigation, byId),
    reviews: events
      .filter((e) => e.review)
      .map((e) => ({
        draft: e.review.draft.classification,
        blocked: e.review.blocked,
      })),
    tokens: run.tokens,
    cost: run.cost,
  };
  if (!judgment) return result;
  const ratings = annotation.parse(judgment);
  if (ratings.report !== report?.id) throw Error("Wrong report revision");
  const { observations, findings } = trace(byId, report);
  result.scope = ratings.scope ?? null;
  if (ratings.questions) {
    if (
      ratings.questions.length !== gold.questions.length ||
      ratings.questions.flat().some((id) => !observations.has(id))
    )
      throw Error("Map each gold question to cited observations");
    if (ratings.questions.length)
      result.coverage =
        ratings.questions.filter((q) => q.length).length /
        ratings.questions.length;
  }
  if (ratings.supported) {
    const entries = Object.entries(ratings.supported);
    if (
      entries.length !== findings.size ||
      entries.some(([id]) => !findings.has(id))
    )
      throw Error("Judge each cited finding");
    if (entries.length)
      result.supported = entries.filter(([, ok]) => ok).length / entries.length;
  }
  if (ratings.ignoredGaps?.some((id) => byId.get(id)?.type !== "gap"))
    throw Error("Unknown gap");
  result.ignoredGaps = ratings.ignoredGaps ?? null;
  return result;
}

if (import.meta.main) {
  const [run, collection, index, judgment] = process.argv.slice(2);
  const read = (file) => JSON.parse(readFileSync(file, "utf8"));
  console.log(
    JSON.stringify(
      evaluate(read(run), read(collection)[index], judgment && read(judgment)),
      null,
      2,
    ),
  );
}
