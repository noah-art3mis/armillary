import { PublicError } from "../domain/rejection.ts";
import { datedItem, comparison } from "./samples.js";
export { claimDate, datedCase } from "./samples.js";
import { randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

function collection(dir, name = "averitec-dev.json") {
  const rows = JSON.parse(readFileSync(join(dir, name), "utf8"));
  if (!Array.isArray(rows) || !rows.length)
    throw new PublicError("Invalid collection");
  return rows;
}

export async function investigateHistorical(app, row, options) {
  const { claim, date, endPublishedDate } = datedItem(row, 0);
  if (!date) throw new PublicError("A historical run requires a dated claim");
  return app.create({ ...options, text: claim, time: date, endPublishedDate });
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
