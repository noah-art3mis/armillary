import { randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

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
    return { id: "averitec-" + index, claim };
  } catch {
    throw Error("AVeriTeC collection unavailable");
  }
}
