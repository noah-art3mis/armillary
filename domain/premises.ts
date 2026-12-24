import type { Investigation, InvestigationEvent as Event } from "./events.ts";
import { active, dependsOnParent, assessHistory } from "./dependencies.ts";
import { PublicError } from "./rejection.ts";
// Tool feedback is data, not an evidence node. Only send the IDs, kinds
// and corrective actions needed to retry, never a dump of the case.
export function validateReferences(
  state: Investigation,
  args: { parent: string; links?: string[]; type?: string; relation?: string },
  inactive: (state: Investigation, event: Event) => string | undefined,
  operation: string,
) {
  const items = new Map(state.events.map((e) => [e.id, e]));
  const invalid: NonNullable<PublicError["invalid"]> = [];
  function reject(id: string, action: string) {
    invalid.push({ id, type: items.get(id)?.type ?? "unknown", action });
  }
  const parent = items.get(args.parent);
  if (
    operation === "quote" &&
    (parent?.type !== "source" || inactive(state, parent))
  )
    reject(
      args.parent,
      "Choose a current saved source ID as parent. Read the source first if needed, then quote its exact text.",
    );
  else if (!parent || parent.type === "execution")
    reject(args.parent, "Choose a recorded question or claim as parent.");
  else if (
    inactive(state, parent) ||
    (!active(parent) && dependsOnParent(args, parent))
  )
    reject(
      parent.id,
      "Choose a current parent outside the stopped or corrected thread.",
    );
  const finding = args.type === "finding",
    report = args.type === "report";
  const guidance = report
    ? "Link accepted finding IDs or unresolved gap IDs. Record those before retrying the report."
    : "Use quote with assertions on a saved source or describe an observation. Link the returned assertion ID or an accepted finding ID.";
  for (const id of args.links ?? []) {
    const item = items.get(id);
    if (!item) reject(id, "Use a returned ID. " + guidance);
    else if (inactive(state, item) || !active(item))
      reject(id, "Replace this inactive or unfinished item. " + guidance);
    else if (report && !["finding", "gap"].includes(item.type))
      reject(id, guidance);
    else if (finding && !["finding", "assertion"].includes(item.type)) {
      if (item.type === "search") {
        const sources = state.events.filter(
          (e) =>
            e.type === "source" &&
            items.get(e.parent)?.parent === id &&
            !inactive(state, e),
        );
        reject(
          id,
          "Read a result URL, then quote the saved source and link the assertion ID." +
            (sources.length
              ? " Already saved for this search: " +
                sources.map((s) => s.id).join(", ") +
                "."
              : ""),
        );
      } else if (item.type === "source")
        reject(
          id,
          "Call quote with parent " +
            id +
            " and exact source text plus assertions. Link the returned assertion ID.",
        );
      else reject(id, guidance);
    } else if (item.type === "execution")
      reject(id, "Use an accepted event instead of an execution error.");
  }
  const missing = [];
  if (finding && !args.links?.length) missing.push(guidance);
  if (report && !args.links?.length) {
    const { current, gaps } = assessHistory(state.events);
    const ids = current
      .filter((e) => e.type === "finding" || gaps.has(e.id))
      .map((e) => e.id);
    missing.push(
      args.links === undefined
        ? "Report rejected because the links field is missing."
        : "Report rejected because the links array is empty.",
      ids.length
        ? "Set links to a JSON array of the finding or open gap IDs you relied on. Available IDs " +
            JSON.stringify(ids) +
            ". Inline citations alone do not supply links."
        : guidance,
    );
  }
  if (finding && !args.relation)
    missing.push(
      "Specify relation: supports, contradicts, context, or insufficient.",
    );
  if (invalid.length || missing.length) {
    const error = new PublicError(
      [
        ...invalid.map((r) => r.id + " (" + r.type + "): " + r.action),
        ...missing,
      ].join(" "),
    );
    error.invalid = invalid;
    throw error;
  }
  return parent!;
}

export const isObservation = (
  event: Event,
): event is Event<"observation" | "passage"> =>
  ["observation", "passage"].includes(event?.type);
// Only use premises reachable from this decision. An unrelated finding
// elsewhere in the history cannot settle a comparison or resolve a gap.
export function premises(
  byId: Map<string | undefined, Event>,
  links: string[],
  { historical = false } = {},
) {
  const result = new Map<string, Event>();
  const pending = [...links].reverse();
  while (pending.length) {
    const item = byId.get(pending.pop());
    if (!item || (!historical && !active(item)) || result.has(item.id))
      continue;
    result.set(item.id, item);
    if (item.type === "finding" || item.type === "assertion")
      for (const link of item.links.toReversed()) pending.push(link);
  }
  return [...result.values()];
}
