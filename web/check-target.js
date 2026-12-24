function checkTarget(check, byId) {
  const target = byId(check.target);
  if (target?.type !== "question") return target?.title;
  const scopes = target.scopes ?? [];
  const index = check.scope ?? (scopes.length === 1 ? 0 : undefined);
  return scopes[index]?.title ?? target.title;
}

export function term(key, t) {
  const name =
    key === "comparisonPeriod"
      ? "Comparison period"
      : key[0].toUpperCase() + key.slice(1);
  return t(name);
}

export function checkLabel(check, byId, t) {
  return [
    checkTarget(check, byId),
    term(check.role, t),
    term(check.status, t),
    check.value,
  ]
    .filter(Boolean)
    .join(" · ");
}
