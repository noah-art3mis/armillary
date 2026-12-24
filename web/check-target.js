export function checkTarget(check, byId) {
  const target = byId(check.target);
  if (target?.type !== "question") return target?.title;
  const scopes = target.scopes ?? [];
  const index = check.scope ?? (scopes.length === 1 ? 0 : undefined);
  return scopes[index]?.title ?? target.title;
}
