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

// Keep annotations and verdicts outside both investigator interfaces.
export function randomAVeriTeCItem(dir) {
  try {
    const rows = JSON.parse(
      readFileSync(join(dir, "averitec-dev.json"), "utf8"),
    );
    return blindItem(rows);
  } catch {
    throw Error("AVeriTeC collection unavailable");
  }
}
export function blindItem(rows) {
  try {
    if (!Array.isArray(rows) || !rows.length) throw Error();
    const index = randomInt(rows.length);
    const claim = rows[index].claim;
    if (typeof claim !== "string" || !claim.trim()) throw Error();
    const item = { id: "averitec-" + index, claim };
    if (rows[index].claim_date) {
      const end = new Date(claimDate(rows[index].claim_date));
      end.setUTCDate(end.getUTCDate() + 1);
      item.endPublishedDate = end.toISOString();
    }
    return item;
  } catch {
    throw Error("AVeriTeC collection unavailable");
  }
}
