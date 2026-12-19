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
      status: z.enum(["checked", "disputed", "unverified"]),
      citations: z.array(z.object({ url, quote: text })),
    }),
  ),
});
