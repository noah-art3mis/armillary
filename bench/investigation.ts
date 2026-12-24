import type {
  InvestigationEvent as Event,
  Investigation,
} from "../domain/events.ts";
import { openArchive } from "../projections/archive.ts";
import { format } from "../projections/archive-schema.ts";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { isObservation, premises } from "../domain/premises.ts";
import { claimDate } from "./samples.ts";
import { partition, restoreHistory } from "../domain/history.ts";

const annotation = z.strictObject({
  report: z.string(),
  scope: z.boolean().optional(),
  questions: z.array(z.array(z.string())).optional(),
  supported: z.record(z.string(), z.boolean()).optional(),
  ignoredGaps: z.array(z.string()).optional(),
});

function trace(
  byId: Map<string | undefined, Event>,
  report: Event<"report">,
  options?: Parameters<typeof premises>[2],
) {
  const observations = new Set<string>(),
    findings = new Set<string>();
  for (const event of premises(byId, report.links, options)) {
    if (isObservation(event)) observations.add(event.id);
    if (event.type === "finding") findings.add(event.id);
  }
  return { observations, findings };
}

function changes(events: Event[], byId: Map<string | undefined, Event>) {
  const changes = [];
  let previous: Event<"report"> | undefined;
  let requests: string[] = [];
  for (const event of events) {
    if (event.actor === "user" && event.type !== "claim" && previous)
      requests.push(event.id);
    if (event.type !== "report") continue;
    if (previous && requests.length) {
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

const goldRow = z.object({
  claim: z.string(),
  claim_date: z.string().nullish(),
  label: z.string().optional(),
  questions: z.array(z.unknown()).optional(),
});
type Grades = {
  scope: boolean | null;
  coverage: number | null;
  supported: number | null;
  ignoredGaps: string[] | null;
};
type Run = Pick<Investigation, "events"> &
  Partial<Pick<Investigation, "tokens" | "cost">> & { status?: string };
export function evaluate(
  run: Run,
  gold: z.infer<typeof goldRow>,
  judgment?: unknown,
) {
  const { events, status } = restoreHistory(structuredClone(run));
  const claim = events.find((e) => e.type === "claim");
  if (!claim || claim.title !== gold.claim) throw Error("Wrong claim");
  const { verdict: report, investigation, byId } = partition(events);
  const grades: Grades = {
    scope: null,
    coverage: null,
    supported: null,
    ignoredGaps: null,
  };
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
    followups: changes(investigation, byId),
    reviews: events.flatMap(({ review }) =>
      review
        ? [
            {
              draft: review.draft.classification,
              blocked: review.blocked,
            },
          ]
        : [],
    ),
    tokens: run.tokens,
    cost: run.cost,
  };
  if (!judgment) return { ...result, ...grades };
  const ratings = annotation.parse(judgment);
  if (!report || ratings.report !== report.id)
    throw Error("Wrong report revision");
  const { observations, findings } = trace(byId, report);
  grades.scope = ratings.scope ?? null;
  if (ratings.questions) {
    if (
      ratings.questions.length !== gold.questions?.length ||
      ratings.questions.flat().some((id) => !observations.has(id))
    )
      throw Error("Map each gold question to cited observations");
    if (ratings.questions.length)
      grades.coverage =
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
      grades.supported = entries.filter(([, ok]) => ok).length / entries.length;
  }
  if (ratings.ignoredGaps?.some((id) => byId.get(id)?.type !== "gap"))
    throw Error("Unknown gap");
  grades.ignoredGaps = ratings.ignoredGaps ?? null;
  return { ...result, ...grades };
}

if (import.meta.main) {
  const [run, collection, index, judgment] = process.argv.slice(2);
  const read = (file: string): unknown =>
    JSON.parse(readFileSync(file, "utf8"));
  const source = z.looseObject({}).parse(read(run));
  const saved = openArchive(JSON.stringify({ ...source, format }));
  const rows = z.array(z.unknown()).parse(read(collection));
  console.log(
    JSON.stringify(
      evaluate(
        saved,
        goldRow.parse(rows[Number(index)]),
        judgment && read(judgment),
      ),
      null,
      2,
    ),
  );
}
