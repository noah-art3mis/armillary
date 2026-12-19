import { trace } from "./decisions.js";
const kinds = {
  claim: "Source",
  thread: "Question",
  document: "Evidence",
  fact_check: "Fact-check",
  skill: "Action",
  fact: "Finding",
  citation: "Evidence",
  search: "Search",
  web: "Evidence",
};
export function presentation({ nodes, edges }, history, report) {
  const records = {},
    links = new Map(),
    parents = new Map();
  const outcomes = new Map(
    trace(history).activations.map((a) => [a.index, a.outcome]),
  );
  const web = history.filter((e) => e.type === "web");
  for (const edge of edges) {
    const { from, to, type } = edge;
    for (const [a, b] of [
      [from, to],
      [to, from],
    ]) {
      if (!links.has(a)) links.set(a, new Set());
      links.get(a).add(b);
    }
    if (
      !parents.has(to) ||
      type === "uses" ||
      type === "cites" ||
      (type === "triggers" && from !== "claim")
    )
      parents.set(to, edge);
  }
  const rows = [[], [], [], []];
  for (const [i, n] of nodes.entries()) {
    const index = Number(n.id.split("-")[1]);
    const step = history[index];
    const event =
      n.type === "skill" || n.type === "thread"
        ? step
        : n.type === "web" || n.type === "search"
          ? web[index]
          : n.type === "claim"
            ? history[0]
            : history.at(-1);
    const fact = n.type === "fact" ? report.facts[index] : null;
    const parent = parents.get(n.id);
    const label = n.url
      ? new URL(n.url).hostname
      : n.type === "skill"
        ? step.thread
        : (fact?.status ?? kinds[n.type]);
    const summary = n.type === "skill" ? step.reason : n.text || kinds[n.type];
    records[n.id] = {
      code: String(i + 1).padStart(2, "0"),
      kind: kinds[n.type],
      label,
      summary,
      detail: n.type === "skill" ? step.reason : n.text,
      note:
        n.type === "skill"
          ? (outcomes.get(index) ?? undefined)
          : fact?.challenge,
      url: n.url,
      skills: n.skills,
      date: event.at.slice(11, 19) + " UTC",
      place: "",
      parent: parent?.from,
      edge: parent?.type === "cites" ? "cites" : "",
      links: [...(links.get(n.id) ?? [])],
    };
    if (n.type !== "claim")
      rows[
        n.type === "thread"
          ? 0
          : n.type === "fact"
            ? 1
            : n.type === "citation"
              ? 2
              : 3
      ].push(n.id);
  }
  return { records, rows };
}
export function positions(rows, columns) {
  const layers = [["claim"]];
  for (const group of rows)
    for (let i = 0; i < group.length; i += columns)
      layers.push(group.slice(i, i + columns));
  const Pyramid = {},
    Radial = { claim: [50, 50] },
    Constellation = { claim: [50, 50] };
  layers.forEach((layer, i) =>
    layer.forEach(
      (id, j) =>
        (Pyramid[id] = [
          50 + ((j - (layer.length - 1) / 2) * 100) / columns,
          ((i + 0.5) * 100) / layers.length,
        ]),
    ),
  );
  const rest = layers.slice(1).flat();
  rest.forEach((id, i) => {
    const angle = (i * 2 * Math.PI) / rest.length - Math.PI / 2;
    const radius = 10 + 31 * Math.sqrt((i + 1) / rest.length);
    Radial[id] = [50 + 40 * Math.cos(angle), 50 + 40 * Math.sin(angle)];
    Constellation[id] = [
      50 + radius * Math.cos(i * 2.4),
      50 + radius * Math.sin(i * 2.4),
    ];
  });
  return { layouts: { Pyramid, Radial, Constellation }, levels: layers.length };
}
