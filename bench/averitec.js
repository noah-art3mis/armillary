import { z } from "zod";
import { randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export function claimDate(value) {
  const [day, month, year, ...rest] = value.split("-");
  if (rest.length) throw Error("Invalid claim date");
  return z.iso
    .date()
    .parse([year, month.padStart(2, "0"), day.padStart(2, "0")].join("-"));
}

// Keep annotations and verdicts outside both investigator interfaces.
export function randomAVeriTeCItem(dir) {
  try {
    const rows = JSON.parse(
      readFileSync(join(dir, "averitec-dev.json"), "utf8"),
    );
    if (!Array.isArray(rows) || !rows.length) throw Error();
    const index = randomInt(rows.length);
    const claim = rows[index].claim;
    if (typeof claim !== "string" || !claim.trim()) throw Error();
    const date = rows[index].claim_date;
    return {
      id: "averitec-" + index,
      claim,
      ...(date && { time: claimDate(date) }),
    };
  } catch {
    throw Error("AVeriTeC collection unavailable");
  }
}
