import { z } from "zod";
import { submission } from "../bench/submission.js";
const text = z.string().refine((s) => !!s.trim());
export const url = z.url({ protocol: /^https?$/ }).refine((s) => {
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
      relation: z
        .enum(["supports", "contradicts", "contextualizes", "insufficient"])
        .optional(),
      status: z.enum(["checked", "disputed", "unverified"]),
      citations: z.array(z.object({ url, quote: text })),
    }),
  ),
});

// Archives may lack an assessment. A new investigation must make one explicitly.
export const investigationReport = reportSchema.extend({
  facts: z.array(reportSchema.shape.facts.element.required()),
});
export function needsRevision(report) {
  return (
    !report.facts.length ||
    report.facts.some((f) => f.status !== "checked" || !f.citations.length)
  );
}
export function validateReport(report, claim, count) {
  if (!count) throw Error("Missing web activity");
  if (report.claim !== claim) throw Error("Claim changed");
  if (
    report.origin !== null &&
    !report.facts.some((f) => f.text === report.origin && f.citations.length)
  )
    throw Error("Unlinked origin");
}
