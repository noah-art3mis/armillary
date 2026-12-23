import { PublicError } from "../domain/rejection.js";
import { z } from "zod";
import { randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export function claimDate(value) {
  const [d, m, y] = value.split("-");
  return z.iso
    .date()
    .parse([y, m.padStart(2, "0"), d.padStart(2, "0")].join("-"));
}

function collection(dir, name = "averitec-dev.json") {
  const rows = JSON.parse(readFileSync(join(dir, name), "utf8"));
  if (!Array.isArray(rows) || !rows.length)
    throw new PublicError("Invalid collection");
  return rows;
}

function datedItem(row, index) {
  return datedCase(
    "averitec-" + index,
    row.claim,
    row.claim_date && claimDate(row.claim_date),
  );
}

export async function investigateHistorical(app, row, options) {
  const { claim, date, endPublishedDate } = datedItem(row, 0);
  if (!date) throw new PublicError("A historical run requires a dated claim");
  return app.create({ ...options, text: claim, time: date, endPublishedDate });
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

function references(dir) {
  let supplemental;
  return (row, index) => {
    if (row.label) return row;
    if (!supplemental) {
      try {
        supplemental = collection(dir, "averitec-reference.json");
      } catch {
        supplemental = [];
      }
    }
    const ref = supplemental[index];
    return ref?.label &&
      ref.claim === row.claim &&
      ref.claim_date === row.claim_date
      ? ref
      : null;
  };
}

function comparison(row) {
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

export function averitecCases(dir) {
  const rows = collection(dir),
    lookup = references(dir);
  return rows.map((row, index) => {
    const item = datedItem(row, index);
    const ref = lookup(row, index);
    if (ref) item.metadata = comparison(ref);
    return item;
  });
}

export function averitecReference(dir, index) {
  const row = collection(dir)[index];
  return row ? references(dir)(row, index) : null;
}

export function randomAVeriTeCItem(dir) {
  try {
    const rows = collection(dir);
    return blindItem(rows);
  } catch {
    throw new PublicError("AVeriTeC collection unavailable");
  }
}
export function blindItem(rows) {
  try {
    const index = randomInt(rows.length);
    const { id, claim, endPublishedDate } = datedItem(rows[index], index);
    return { id, claim, ...(endPublishedDate && { endPublishedDate }) };
  } catch {
    throw new PublicError("AVeriTeC collection unavailable");
  }
}
