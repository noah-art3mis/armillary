import { readFileSync } from "node:fs";
import { z } from "zod";
import { submission } from "../bench/submission.js";
const text = z.string().refine((s) => !!s.trim());
const url = z.url({ protocol: /^https?$/ }).refine((s) => {
  const u = new URL(s);
  return !u.username && !u.password;
});
export const reportSchema = z.object({
  claim: text,
  initialVerdict: submission.label,
  verdict: submission.label,
  origin: text.nullable(),
  facts: z.array(
    z.object({
      text,
      challenge: text,
      status: z.enum(["checked", "disputed", "unverified"]),
      citations: z.array(z.object({ url, quote: text })),
    }),
  ),
});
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

export function score(input, reference = {}) {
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
    selfReportedVerdictChanged: r.initialVerdict !== r.verdict,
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
      !r.facts.length ||
      r.facts.some((f) => f.status !== "checked" || !f.citations.length) ||
      !!a.unsupported?.length ||
      a.claimPreserved === false ||
      a.originCorrect === false ||
      correct === false,
  };
}
export function addUsage(totals, usage) {
  for (const [field, value] of Object.entries(usage)) {
    totals[field] =
      totals[field] === null || !Number.isFinite(value)
        ? null
        : (totals[field] ?? 0) + value;
  }
}
export function telemetry(elapsedMs, toolCalls, queries, tokens) {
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
  const read = (f) => JSON.parse(readFileSync(f, "utf8"));
  const grades = score(read(root + "/report.json"), read(file));
  console.log(
    JSON.stringify({ ...read(root + "/metrics.json"), ...grades }, null, 2),
  );
}
