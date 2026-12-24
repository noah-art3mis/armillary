import type { Decision } from "./decisions.ts";

export type Translate = (key: string) => string;

const intentions: Partial<Record<Decision["event"], string>> = {
  draft: "Review findings",
  ready: "Prepare the report",
  finish: "Finish the investigation",
};

export function intention(step: Decision, t: Translate) {
  if (step.reason !== step.event) return step.reason;
  return t(intentions[step.event] ?? step.reason);
}
export function scopeLines(
  scope: NonNullable<Decision["scope"]>,
  t: Translate,
) {
  return [
    scope.restatement,
    [
      scope.time ?? t("Time not stated"),
      scope.place ?? t("Place not stated"),
    ].join(" · "),
    ...scope.claims.map((s, i) => i + 1 + ". " + s),
  ];
}
