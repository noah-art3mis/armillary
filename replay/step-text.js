export function intention(step, t) {
  if (step.reason !== step.event) return step.reason;
  return t(
    {
      draft: "Review findings",
      ready: "Prepare the report",
      finish: "Finish the investigation",
    }[step.event] ?? step.reason,
  );
}
export function scopeLines(scope, t) {
  return [
    scope.restatement,
    [
      scope.time ?? t("Time not stated"),
      scope.place ?? t("Place not stated"),
    ].join(" · "),
    ...scope.claims.map((s, i) => i + 1 + ". " + s),
  ];
}
