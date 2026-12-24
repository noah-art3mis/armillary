import type { Translate } from "./panel-search.ts";
import type { Check } from "../domain/events.ts";
import type { Workbench } from "./workbench.ts";

function checkTarget(check: Check, byId: Workbench["byId"]) {
  const target = byId(check.target);
  if (target?.type !== "question") return target?.title;
  const scopes = target.scopes ?? [];
  const index = check.scope ?? (scopes.length === 1 ? 0 : undefined);
  return (
    (index === undefined ? undefined : scopes[index]?.title) ?? target.title
  );
}

export function term(key: string, t: Translate) {
  const name =
    key === "comparisonPeriod"
      ? "Comparison period"
      : key[0].toUpperCase() + key.slice(1);
  return t(name);
}

export function checkLabel(
  check: Check,
  byId: Workbench["byId"],
  t: Translate,
) {
  return [
    checkTarget(check, byId),
    term(check.role, t),
    term(check.status, t),
    check.value,
  ]
    .filter(Boolean)
    .join(" · ");
}
