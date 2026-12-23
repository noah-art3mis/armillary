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
  if (!Array.isArray(rows) || !rows.length) throw Error("Invalid collection");
  return rows;
}

function blindItem(row, index) {
  const { claim, claim_date } = row;
  if (typeof claim !== "string" || !claim.trim()) throw Error("Invalid claim");
  const item = { id: "averitec-" + index, claim };
  if (claim_date) {
    item.date = claimDate(claim_date);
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
    const item = blindItem(row, index);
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
    const index = randomInt(rows.length);
    const { id, claim, endPublishedDate } = blindItem(rows[index], index);
    return { id, claim, ...(endPublishedDate && { endPublishedDate }) };
  } catch {
    throw Error("AVeriTeC collection unavailable");
  }
}
