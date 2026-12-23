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

export function averitecCases(dir) {
  return collection(dir).map(blindItem);
}

export function averitecReference(dir, index) {
  const row = collection(dir)[index];
  if (!row) return null;
  const reference = row.label
    ? row
    : collection(dir, "averitec-reference.json")[index];
  return reference?.label &&
    reference.claim === row.claim &&
    reference.claim_date === row.claim_date
    ? reference
    : null;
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
