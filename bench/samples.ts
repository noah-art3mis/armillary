import { z } from "zod";
import { PublicError } from "../domain/rejection.ts";

export const datedRow = z.object({
  claim: z.unknown(),
  claim_date: z.string().nullish(),
});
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
export type DatedCase = {
  id: string;
  claim: string;
  date?: string;
  endPublishedDate?: string;
};

export function claimDate(value: string) {
  const [d, m, y] = value.split("-");
  return z.iso
    .date()
    .parse([y, m.padStart(2, "0"), d.padStart(2, "0")].join("-"));
}

export function datedItem(input: unknown, index: number) {
  const row = datedRow.parse(input);
  return datedCase(
    "averitec-" + index,
    row.claim,
    row.claim_date && claimDate(row.claim_date),
  );
}

export function datedCase(id: string, claim: unknown, date?: string | null) {
  if (typeof claim !== "string" || !claim.trim())
    throw new PublicError("Invalid claim");
  const item: DatedCase = { id, claim };
  if (date) {
    item.date = z.iso.date().parse(date);
    const end = new Date(item.date);
    end.setUTCDate(end.getUTCDate() + 1);
    item.endPublishedDate = end.toISOString();
  }
  return item;
}

const metadataValue = z
  .union([z.string(), z.number(), z.boolean(), z.array(z.string())])
  .nullish();
export type SampleMetadata = Record<string, z.infer<typeof metadataValue>>;
const comparisonRow = z.object({
  speaker: metadataValue,
  reporting_source: metadataValue,
  location_ISO_code: metadataValue,
  claim_types: metadataValue,
  fact_checking_strategies: metadataValue,
  required_reannotation: metadataValue,
  questions: z.unknown().optional(),
});
const metadataAnswer = z.object({
  answer_type: z.string().nullish(),
  source_medium: z.string().nullish(),
});
export function comparison(input: unknown): SampleMetadata | undefined {
  const row = comparisonRow.parse(input);
  const questions = Array.isArray(row.questions) ? row.questions : [];
  const question = z.object({ answers: z.array(z.unknown()) });
  const answers = questions.flatMap(
    (q: unknown) => question.safeParse(q).data?.answers ?? [],
  );
  const distinct = (key: "answer_type" | "source_medium") => [
    ...new Set(
      answers.flatMap((value) => {
        const a = metadataAnswer.safeParse(value);
        return a.success && a.data[key] ? [a.data[key]] : [];
      }),
    ),
  ];
  const metadata = {
    speaker: row.speaker,
    reportingSource: row.reporting_source,
    location: row.location_ISO_code,
    types: row.claim_types,
    strategies: row.fact_checking_strategies,
    answerTypes: distinct("answer_type"),
    formats: distinct("source_medium"),
    reannotation: row.required_reannotation,
  };
  return Object.values(metadata).some((value) =>
    Array.isArray(value) ? value.length : value != null,
  )
    ? metadata
    : undefined;
}

const evidence = z.object({
  id: z.string().optional(),
  text: z.string().optional(),
  url: z.string().optional(),
  date: z.string().optional(),
  relevant: z.boolean(),
  gold: z.boolean(),
  stance: z.string().optional(),
});
export const collectionReference = z.looseObject({
  claim: z.string(),
  date: z.string().optional(),
  label: z.string().nullable().optional(),
  fact_checking_article: z.string().optional(),
  justification: z.string().optional(),
  evidence: z.array(evidence).optional(),
});
type Reference = z.infer<typeof collectionReference>;

export type DatasetCase = Reference & { metadata: SampleMetadata };
type DruidCase = DatasetCase & { evidence: z.infer<typeof evidence>[] };
export type CsvRow = Record<string, string>;
function optional(value?: string) {
  const text = value?.trim();
  return text && text !== "-" && text !== "None" ? text : undefined;
}

export function druid(rows: CsvRow[]) {
  const claims = new Map<string, DruidCase>();
  for (const row of rows) {
    const id = row.claim_id;
    const item = claims.get(id) ?? {
      claim: row.claim,
      date: row.claim_date,
      metadata: { claimant: optional(row.claimant) },
      label: row.factcheck_verdict,
      fact_checking_article: row.claim_source,
      evidence: [],
    };
    if (
      item.claim !== row.claim ||
      item.date !== row.claim_date ||
      item.label !== row.factcheck_verdict
    )
      throw Error("Inconsistent claim " + id);
    const flag = (value: string) => {
      if (value !== "True" && value !== "False")
        throw Error("Missing DRUID annotation");
      return value === "True";
    };
    item.evidence.push({
      id: row.id,
      text: row.evidence,
      url: row.evidence_source,
      date: row.evidence_date,
      relevant: flag(row.relevant),
      gold: flag(row.is_gold),
      stance: row.evidence_stance,
    });
    claims.set(id, item);
  }
  for (const item of claims.values()) {
    const dates = item.evidence
      .map((e) => optional(e.date))
      .filter(Boolean)
      .sort();
    item.metadata = {
      ...item.metadata,
      passages: item.evidence.length,
      sources: new Set(
        item.evidence.map((e) => optional(e.url)).filter(Boolean),
      ).size,
      earliest: dates[0],
      latest: dates.at(-1),
    };
  }
  return claims;
}

export function multifc(rows: CsvRow[], test: boolean) {
  const claims = new Map<string, DatasetCase>();
  for (const row of rows) {
    if (!row.claim?.trim()) continue;
    if (claims.has(row.claimID)) throw Error("Duplicate claim");
    const date = z.iso.date().safeParse(row.climate);
    claims.set(row.claimID, {
      claim: row.claim,
      date: date.success ? date.data : undefined,
      label: test ? null : row.label,
      metadata: {
        linkHost:
          URL.parse(row.claimURL)?.hostname.replace(/^www\./, "") || undefined,
        speaker: optional(row.speaker),
        checker: optional(row.checker),
        categories: optional(row.categories),
        published: optional(row["publish date"]),
      },
      ...(!test && {
        justification: row.reason,
        fact_checking_article: row.claimURL,
      }),
    });
  }
  return claims;
}

export const factckRelease =
  "https://raw.githubusercontent.com/jghm-f/FACTCK.BR/57e25d742ea14cb912069d3f6e9a0333477bc9c3/FACTCKBR.tsv";
// The release's Author field contains malformed URLs, not publisher names.
const publishers = new Map([
  ["aosfatos.org", "Aos Fatos"],
  ["apublica.org", "Truco (Agência Pública)"],
  ["piaui.folha.uol.com.br", "Agência Lupa"],
]);

export function factck(rows: CsvRow[]) {
  const claims = new Map<
    string,
    DatasetCase & {
      fact_checking_article: string;
      metadata: { checker?: string; published: string };
    }
  >();
  for (const [index, row] of rows.entries()) {
    const claim = row.claimReviewed.trim();
    if (!claim) continue;
    claims.set(String(index + 1), {
      claim,
      metadata: {
        checker: publishers.get(new URL(row.URL).hostname),
        published: row.datePublished.split(" ")[0],
      },
      label: optional(row.alternativeName),
      justification: optional(row.reviewBody),
      fact_checking_article: row.URL,
    });
  }
  return claims;
}

export const collections = new Map<
  string,
  {
    file: string;
    delimiter: string;
    read(rows: CsvRow[]): Map<string, DatasetCase>;
  }
>([
  ["factck", { file: "FACTCKBR.tsv", delimiter: "\t", read: factck }],
  ["druid", { file: "druid.tsv", delimiter: "\t", read: druid }],
]);
for (const split of ["dev", "train", "test"]) {
  collections.set("multifc-" + split, {
    file: split + ".csv",
    delimiter: ",",
    read: (rows) => multifc(rows, split === "test"),
  });
}
