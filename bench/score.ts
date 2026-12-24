import { readFileSync } from "node:fs";
import { z } from "zod";
import { submission } from "./submission.ts";
import { reportSchema, url, needsRevision } from "../replay/report.ts";
const indices = z.array(z.number().int().nonnegative());
const annotation = z
  .strictObject({
    expected: submission.label,
    relevant: z.array(url),
    groups: z.array(z.array(url).nonempty()),
    multiHop: indices,
    originCorrect: z.boolean(),
    claimPreserved: z.boolean(),
    unsupported: indices,
    beforeIntervention: submission.label,
  })
  .partial();

export function score(input: unknown, reference: Record<string, unknown> = {}) {
  const r = reportSchema.parse(input);
  const a = annotation.parse(
    Object.fromEntries(Object.entries(reference).filter(([, v]) => v !== null)),
  );
  const members = a.groups?.flat() ?? [];
  if (new Set(members).size !== members.length)
    throw Error("A URL cannot belong to multiple independent groups");
  for (const list of [a.multiHop, a.unsupported])
    if (list?.some((i) => !r.facts[i])) throw Error("Unknown fact");
  const cited = new Set(r.facts.flatMap((f) => f.citations.map((c) => c.url)));
  const relevant = new Set(a.relevant);
  const hits = [...cited].filter((u) => relevant.has(u)).length;
  const correct = a.expected === undefined ? null : a.expected === r.verdict;
  const abstained = r.verdict === "Not Enough Evidence";
  return {
    correct,
    selfReportedVerdictChanged:
      r.initialVerdict === null ? null : r.initialVerdict !== r.verdict,
    abstained,
    appropriateAbstention: abstained ? correct : null,
    precision: a.relevant && cited.size ? hits / cited.size : null,
    recall: relevant.size ? hits / relevant.size : null,
    citedUrls: cited.size,
    independentGroupsCovered:
      a.groups?.filter((group) => group.some((u) => cited.has(u))).length ??
      null,
    successfulMultiHop: a.multiHop ? new Set(a.multiHop).size : null,
    claimPreserved: a.claimPreserved ?? null,
    originCorrect: a.originCorrect ?? null,
    unsupportedFacts: a.unsupported ? new Set(a.unsupported).size : null,
    interventionDelta:
      correct !== null && a.beforeIntervention
        ? Number(correct) - Number(a.beforeIntervention === a.expected)
        : null,
    needsRevision:
      needsRevision(r) ||
      !!a.unsupported?.length ||
      a.claimPreserved === false ||
      a.originCorrect === false ||
      correct === false,
  };
}
type Usage = Record<string, number | null>;
export function addUsage(totals: Usage, usage: Record<string, unknown>) {
  for (const [field, value] of Object.entries(usage)) {
    totals[field] =
      totals[field] === null ||
      typeof value !== "number" ||
      !Number.isFinite(value)
        ? null
        : (totals[field] ?? 0) + value;
  }
}
export function telemetry(
  elapsedMs: number,
  toolCalls: number,
  queries: string[],
  tokens: Usage,
) {
  const normalized = queries
    .map((s) => s.trim().toLowerCase().replace(/\s+/g, " "))
    .filter(Boolean);
  return {
    elapsedMs,
    tokens: { input: null, output: null, ...tokens },
    toolCalls,
    queries: normalized.length,
    repeatedQueries: normalized.length - new Set(normalized).size,
  };
}
if (import.meta.main) {
  const [root, file] = process.argv.slice(2);
  const read = (f: string): unknown => JSON.parse(readFileSync(f, "utf8"));
  const record = z.record(z.string(), z.unknown());
  const grades = score(read(root + "/report.json"), record.parse(read(file)));
  console.log(
    JSON.stringify(
      { ...record.parse(read(root + "/metrics.json")), ...grades },
      null,
      2,
    ),
  );
}
