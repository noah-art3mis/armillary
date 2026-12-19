// Fictional fixture. Only explicit attribution is traversable in the closing sequence.
export const records = {
  post: {
    label: "Post",
    kind: "Source",
    cites: "article",
    detail: "“Airport closed. Local news just reported it.”",
    note: "The post links to a local news article.",
    time: "08:26",
  },
  main: {
    label: "Main claim",
    kind: "Main claim",
    parent: "post",
    edge: "states",
    detail: "The airport closed, and local news just reported the closure.",
    note: "The post makes two claims. Each needs its own evidence.",
    time: "08:30",
  },
  claim: {
    label: "Closure",
    kind: "Subclaim",
    summary: "Airport closed.",
    edge: "includes",
    parent: "main",
    detail: "“Airport closed.”",
    note: "The post is dated 12 May but gives no date for the closure.",
    time: "08:30",
  },
  reporting: {
    label: "News report",
    kind: "Subclaim",
    summary: "Local news just reported it.",
    parent: "main",
    edge: "includes",
    detail: "“Local news just reported it.”",
    note: "The linked article, published at 08:12 UTC, reports a closure. Whether the airport closed remains open.",
    time: "08:30",
  },
  search: {
    label: "Question",
    kind: "Question",
    summary: "Did flights stop on 12 May?",
    edge: "raises",
    parent: "claim",
    detail: 'search("airport closure 12 May")',
    note: "Search returned one bulletin and a link to the flight log.",
    time: "08:31",
  },
  bulletin: {
    label: "Bulletin",
    kind: "Evidence",
    summary: "The authority denied the closure.",
    edge: "found",
    parent: "search",
    detail: "“The airport authority denied the closure.”",
    note: "The bulletin confirms a denial. It does not show whether flights stopped.",
    time: "08:32",
  },
  archive: {
    label: "Flight log",
    kind: "Evidence",
    summary: "No records for 12 May",
    edge: "found",
    parent: "search",
    detail: 'lookup("flights/12-may")',
    note: "The flight archive has no records for that day.",
    time: "08:33",
  },
  article: {
    label: "Article",
    kind: "Document",
    edge: "checked against",
    parent: "reporting",
    cites: "message",
    detail: "“The airport is closed, according to a passenger.”",
    note: "The article cites a passenger’s message.",
    time: "08:12",
  },
  message: {
    label: "Message",
    kind: "Document",
    edge: "cites",
    parent: "article",
    detail: "“Everyone here is saying the airport is closed.”",
    note: "Earliest mention found. The message gives no source.",
    time: "07:48",
  },
};
export function trace(items, id) {
  const seen = new Set();
  while (Object.hasOwn(items, id) && !seen.has(id)) {
    seen.add(id);
    id = items[id].cites;
  }
  return [...seen];
}
export function steps(mode) {
  const trail = trace(records, "post");
  const discovery = Object.keys(records).filter((id) => !trail.includes(id));
  const [source, ...mentions] = trail;
  return [
    source,
    ...(mode === "replay" ? discovery : []),
    ...mentions,
    "report",
  ];
}
export function loadNotes(raw) {
  try {
    const data = JSON.parse(raw);
    if (Array.isArray(data))
      return data.filter(
        (n) =>
          n &&
          Object.hasOwn(records, n.target) &&
          typeof n.text === "string" &&
          typeof n.time === "string",
      );
  } catch {}
  return [];
}
