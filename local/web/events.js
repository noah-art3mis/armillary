const kinds = {
  claim: "Main claim",
  question: "Question",
  source: "Source",
  finding: "Finding",
  search: "Search",
  passage: "Evidence",
  report: "Fact-check",
};
const secondary = new Set(["note", "search", "lead", "instruction", "stop"]);
export const label = (event) =>
  ({
    claim: "Claim",
    note: "Update",
    lead: "Possible next step",
    report: "Proposed verdict",
    gap: "Open question",
  })[event.type] ?? event.type;
export const visible = (e) =>
  !secondary.has(e.type) || ["interrupted", "failed"].includes(e.status);

function branches(events) {
  const result = new Map();
  for (const e of events)
    result.set(
      e.id,
      e.type === "question" ? e.id : (result.get(e.parent) ?? events[0].id),
    );
  return result;
}
export function thread(events, id) {
  return branches(events).get(id);
}
export function mapEvents(events, expanded) {
  const branch = branches(events),
    nearest = new Map();
  const records = Object.create(null);
  for (const e of events) {
    const parent =
      nearest.get(e.parent) ?? (e === events[0] ? undefined : events[0].id);
    if (parent && !visible(e) && !expanded.has(branch.get(e.id))) {
      nearest.set(e.id, parent);
      continue;
    }
    nearest.set(e.id, e.id);
    records[e.id] = {
      parent,
      kind: kinds[e.type] ?? "Action",
      kindName: label(e),
      label: label(e),
      code: "",
      summary: e.title,
      place: "",
      date: e.status ?? "",
      inactive: ["outdated", "stopped"].includes(e.status)
        ? e.status
        : undefined,
    };
  }
  return records;
}

export function sourceLink(value, local = false) {
  if (typeof value !== "string") return null;
  try {
    if (local)
      return value.startsWith("/") &&
        new URL(value, "http://local").origin === "http://local"
        ? value
        : null;
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}
