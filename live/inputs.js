import { readFileSync } from "node:fs";
export function snapshot(plan, source) {
  return {
    claim: readFileSync(source, "utf8").trim(),
    plan: JSON.parse(readFileSync(plan, "utf8")),
  };
}
