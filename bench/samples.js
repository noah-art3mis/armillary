import { z } from "zod";
import { PublicError } from "../domain/rejection.ts";
export function claimDate(value) {
  const [d, m, y] = value.split("-");
  return z.iso
    .date()
    .parse([y, m.padStart(2, "0"), d.padStart(2, "0")].join("-"));
}

export function datedItem(row, index) {
  return datedCase(
    "averitec-" + index,
    row.claim,
    row.claim_date && claimDate(row.claim_date),
  );
}

export function datedCase(id, claim, date) {
  if (typeof claim !== "string" || !claim.trim())
    throw new PublicError("Invalid claim");
  const item = { id, claim };
  if (date) {
    item.date = z.iso.date().parse(date);
    const end = new Date(item.date);
    end.setUTCDate(end.getUTCDate() + 1);
    item.endPublishedDate = end.toISOString();
  }
  return item;
}

export function comparison(row) {
  const questions = Array.isArray(row.questions) ? row.questions : [];
  const answers = questions.flatMap((q) =>
    Array.isArray(q?.answers) ? q.answers : [],
  );
  const distinct = (key) => [
    ...new Set(answers.map((a) => a?.[key]).filter(Boolean)),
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

function optional(value) {
  const text = value?.trim();
  return text && text !== "-" && text !== "None" ? text : undefined;
}

export function druid(rows) {
  const claims = new Map();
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
    const flag = (value) => {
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

export function multifc(rows, test) {
  const claims = new Map();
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

export function factck(rows) {
  const claims = new Map();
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

export const collections = new Map([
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
