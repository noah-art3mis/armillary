import { z } from "zod";
import { submission } from "../bench/submission.js";
const text = z.string().refine((s) => !!s.trim());
export const url = z.url({ protocol: /^https?$/ }).refine((s) => {
  const u = new URL(s);
  return !u.username && !u.password;
});
export const language = z.string().refine((value) => {
  try {
    return Boolean(new Intl.Locale(value));
  } catch {
    return false;
  }
});
const labels = z.object(
  Object.fromEntries(
    [
      "Supported",
      "Refuted",
      "Conflicting Evidence/Cherrypicking",
      "Not Enough Evidence",
      "Origin unresolved",
      "Claim",
      "Finding",
      "Open report",
      "Copy report",
      "Dismiss",
      "checked",
      "unverified",
      "disputed",
      "supports",
      "contradicts",
      "contextualizes",
      "insufficient",
      "Source",
      "Thread",
      "Evidence",
      "Fact-check",
      "Action",
      "Search",
      "Nodes",
      "Investigation log",
      "By type",
      "In order",
      "Connections",
    ].map((key) => [key, text]),
  ),
);
export const reportSchema = z.object({
  claim: text,
  headline: text.optional(),
  language: language.optional(),
  labels: labels.nullable().optional(),
  summary: text.optional(),
  initialVerdict: submission.label.nullable(),
  verdict: submission.label,
  origin: text.nullable(),
  facts: z.array(
    z.object({
      text,
      challenge: text.nullable(),
      relevance: z.int().min(1).max(3).optional(),
      relation: z
        .enum(["supports", "contradicts", "contextualizes", "insufficient"])
        .optional(),
      status: z.enum(["checked", "disputed", "unverified"]),
      citations: z.array(z.object({ url, quote: text })),
    }),
  ),
});

// Archives may lack an assessment. A new investigation must make one explicitly.
export const investigationDraft = reportSchema.omit({ summary: true }).extend({
  initialVerdict: submission.label,
  headline: text,
  language,
  labels: labels.nullable(),
  facts: z.array(
    reportSchema.shape.facts.element
      .required()
      .extend({ challenge: text, relevance: z.int().min(0).max(3) }),
  ),
});
export const investigationReport = investigationDraft.transform((draft) => ({
  ...draft,
  facts: draft.facts.filter((f) => f.relevance > 0),
}));
export function findingStance(fact) {
  if (fact.status !== "checked" || !fact.citations.length)
    return "insufficient";
  return fact.relation;
}
export function needsRevision(report) {
  return (
    !report.facts.length ||
    report.facts.some((f) => f.status !== "checked" || !f.citations.length)
  );
}
export function validateReport(report, claim, count, agent = false) {
  const unresolved =
    agent && report.verdict === "Not Enough Evidence" && !report.facts.length;
  if (!count && !unresolved) throw Error("Missing web activity");
  if (report.claim !== claim) throw Error("Claim changed");
  if (
    report.origin !== null &&
    !report.facts.some((f) => f.text === report.origin && f.citations.length)
  )
    throw Error("Unlinked origin");
}
