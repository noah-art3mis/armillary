import { PublicError } from "../domain/rejection.ts";
import type { Submission } from "../application/session.ts";
import { z } from "zod";
import { comparison, datedItem, datedRow } from "./samples.ts";
import { randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const answer = z.looseObject({
  answer: z.string().nullish(),
  boolean_explanation: z.string().nullish(),
  source_url: z.string().nullish(),
  cached_source_url: z.string().nullish(),
  answer_type: z.string().nullish(),
  source_medium: z.string().nullish(),
});
export const referenceQuestion = z.looseObject({
  question: z.string(),
  answers: z.array(answer),
});
export const referenceRow = datedRow.extend({
  claim: z.string(),
  label: z.string().optional(),
  questions: z.array(referenceQuestion).optional(),
  justification: z.string().nullish(),
  location_ISO_code: z.string().nullish(),
});
const collectionRow = datedRow.loose().extend({
  claim: z.string(),
  label: z.unknown().optional(),
  questions: z.unknown().optional(),
});
type ReferenceRow = z.infer<typeof collectionRow>;
function collection(dir: string, name = "averitec-dev.json") {
  const rows: unknown = JSON.parse(readFileSync(join(dir, name), "utf8"));
  if (!Array.isArray(rows) || !rows.length)
    throw new PublicError("Invalid collection");
  const records: unknown[] = rows;
  return records;
}

export async function investigateHistorical<T>(
  app: { create(input: Submission): Promise<T> },
  row: unknown,
  options: Omit<Submission, "text" | "time" | "endPublishedDate">,
) {
  const { claim, date, endPublishedDate } = datedItem(row, 0);
  if (!date) throw new PublicError("A historical run requires a dated claim");
  return app.create({ ...options, text: claim, time: date, endPublishedDate });
}

function references(dir: string) {
  let supplemental: unknown[] | undefined;
  return (row: ReferenceRow, index: number) => {
    if (row.label) return row;
    if (!supplemental) {
      try {
        supplemental = collection(dir, "averitec-reference.json");
      } catch {
        supplemental = [];
      }
    }
    const parsed = collectionRow.safeParse(supplemental[index]);
    const ref = parsed.success ? parsed.data : null;
    return ref?.label &&
      ref.claim === row.claim &&
      ref.claim_date === row.claim_date
      ? ref
      : null;
  };
}

export function averitecCases(dir: string) {
  const rows = collection(dir),
    lookup = references(dir);
  return rows.map((row, index) => {
    const item = datedItem(row, index);
    const ref = lookup(collectionRow.parse(row), index);
    return ref ? { ...item, metadata: comparison(ref) } : item;
  });
}

export function averitecReference(dir: string, index: number) {
  const row = collection(dir)[index];
  return row ? references(dir)(collectionRow.parse(row), index) : null;
}

export function randomAVeriTeCItem(dir: string) {
  try {
    const rows = collection(dir);
    return blindItem(rows);
  } catch {
    throw new PublicError("AVeriTeC collection unavailable");
  }
}
export function blindItem(rows: unknown) {
  try {
    if (!Array.isArray(rows)) throw Error("Invalid collection");
    const candidates: unknown[] = rows;
    const index = randomInt(candidates.length);
    const { id, claim, endPublishedDate } = datedItem(candidates[index], index);
    return { id, claim, ...(endPublishedDate && { endPublishedDate }) };
  } catch {
    throw new PublicError("AVeriTeC collection unavailable");
  }
}
