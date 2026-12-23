// Tool feedback is data, not an evidence node. Only send the IDs, kinds
// and corrective actions needed to retry, never a dump of the case.
export function validateReferences(state, args, inactive, operation) {
  const items = new Map(state.events.map((e) => [e.id, e]));
  const invalid = [];
  function reject(id, action) {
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
  else if (inactive(state, parent))
    reject(
      parent.id,
      "Choose a current parent outside the stopped or corrected thread.",
    );
  const finding = args.type === "finding",
    report = args.type === "report";
  const guidance = report
    ? "Link accepted finding IDs or unresolved gap IDs. Record those before retrying the report."
    : "Use quote on a saved source and link the returned passage ID or an accepted finding ID.";
  for (const id of args.links ?? []) {
    const item = items.get(id);
    if (!item) reject(id, "Use a returned ID. " + guidance);
    else if (
      inactive(state, item) ||
      ["pending", "failed", "interrupted"].includes(item.status)
    )
      reject(id, "Replace this inactive or unfinished item. " + guidance);
    else if (report && !["finding", "gap"].includes(item.type))
      reject(id, guidance);
    else if (finding && !["finding", "passage"].includes(item.type)) {
      if (item.type === "search") {
        const sources = state.events.filter(
          (e) =>
            e.type === "source" &&
            items.get(e.parent)?.parent === id &&
            !inactive(state, e),
        );
        reject(
          id,
          "Read a result URL, then quote the saved source and link the passage ID." +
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
            " and exact source text. Link the returned passage ID.",
        );
      else reject(id, guidance);
    } else if (item.type === "execution")
      reject(id, "Use an accepted event instead of an execution error.");
  }
  const missing = [];
  if ((finding || report) && !args.links?.length) {
    const kinds = report ? ["finding", "gap"] : ["passage", "finding"];
    const candidates = state.events
      .filter((e) => kinds.includes(e.type) && !inactive(state, e))
      .map((e) => e.id);
    missing.push(
      "Supply the links array in the tool arguments. Inline citations alone do not populate links. " +
        guidance +
        (candidates.length ? " Available IDs: " + candidates.join(", ") : ""),
    );
  }
  if (finding && !args.relation)
    missing.push(
      "Specify relation: supports, contradicts, context, or insufficient.",
    );
  if (invalid.length || missing.length) {
    const error = new Error(
      [
        ...invalid.map((r) => r.id + " (" + r.type + "): " + r.action),
        ...missing,
      ].join(" "),
    );
    error.invalid = invalid;
    throw error;
  }
  return parent;
}
