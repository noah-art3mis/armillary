import { z } from "zod";
const text = z.string().refine((s) => !!s.trim());
const citation = z.object({
  id: text,
  question: text,
  answer: text,
  quote: text,
});
export const submission = {
  label: z.enum([
    "Supported",
    "Refuted",
    "Conflicting Evidence/Cherrypicking",
    "Not Enough Evidence",
  ]),
  evidence: z.array(citation),
};
const prediction = z.object({
  ...submission,
  searches: z.array(z.object({ query: text, ids: z.array(text) })),
  evidence: z.array(
    citation.extend({
      url: z.url({ protocol: /^https?$/ }),
      published: z.iso.date(),
      captured: z.iso.date(),
    }),
  ),
});
export function validatePrediction(p) {
  const { label, evidence, searches } = prediction.parse(p);
  if (p.mode === "closed") {
    if (evidence.length || searches.length)
      throw Error("Unexpected closed-book retrieval");
    return;
  }
  if (!evidence.length && label !== "Not Enough Evidence")
    throw Error("Missing evidence");
  const retrieved = new Set(searches.flatMap((s) => s.ids));
  for (const e of evidence) {
    if (
      !retrieved.has(e.id) ||
      e.published > e.captured ||
      e.captured >= p.before
    )
      throw Error("Invalid retrieval trace");
  }
}
