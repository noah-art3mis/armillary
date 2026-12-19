import { readFileSync } from "node:fs";
export function snapshot(plan, source) {
  return {
    claim: readFileSync(source, "utf8").trim(),
    plan: JSON.parse(readFileSync(plan, "utf8")),
  };
}

const presets = new Map([
  ["light", { model: "gpt-6-luna", effort: "high" }],
  ["heavy", { model: "gpt-6.3-astra", effort: "low" }],
]);
export function resolvePlan(plan) {
  const preset = presets.get(plan.model);
  if (!preset) return plan;
  if (plan.effort !== undefined)
    throw Error("A model preset already specifies effort");
  return { ...plan, ...preset };
}
