import { z } from "zod";
import { classifications } from "../domain/classifications.ts";
const text = z.string().refine((s) => !!s.trim());
const citation = z.object({
  id: text,
  question: text,
  answer: text,
  quote: text,
});
export const submission = {
  label: z.enum(classifications),
  evidence: z.array(citation),
};
export const prediction = z.object({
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
export type SearchTrace = z.infer<typeof prediction>["searches"];
export function validatePrediction(p: unknown) {
  const { mode, before, label, evidence, searches } = prediction
    .extend({
      mode: z.string().optional(),
      before: z.string().optional(),
    })
    .parse(p);
  if (mode === "closed") {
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
      (before !== undefined && e.captured >= before)
    )
      throw Error("Invalid retrieval trace");
  }
}
