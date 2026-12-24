import { arrange } from "../prototype/layout/index.ts";

// The saved discovery tree in Constellation layout, with uniform dots
// in place of measured cards. Only parent indexes, kinds and assessments leave the store.
export function thumbnail(graph: [number, string, string?][]) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 100 80");
  svg.setAttribute("aria-hidden", "true");
  const records = graph.map(([index, kind]) => ({
    kind,
    parent: index < 0 ? undefined : String(index),
  }));
  const sizes = Object.keys(records).map((id) => ({
    id,
    width: 72,
    height: 44,
  }));
  const { nodes, scale } = arrange(
    Object.fromEntries(Object.entries(records)),
    "Constellation",
    sizes,
    100,
    80,
  );
  function shape(tag: string, attrs: Record<string, number | string>) {
    const el = document.createElementNS(svg.namespaceURI, tag);
    for (const [key, value] of Object.entries(attrs))
      el.setAttribute(key, String(value));
    svg.append(el);
  }
  for (const n of nodes) {
    if (!n.parent) continue;
    const source = nodes[Number(n.parent)];
    shape("path", {
      d:
        "M" +
        [source.x, source.y, ...n.route, n.x, n.y]
          .map((v) => v * scale)
          .join(" "),
      stroke: "currentColor",
      opacity: 0.55,
      fill: "none",
    });
  }
  for (const n of nodes) {
    const assessment = graph[Number(n.id)][2];
    shape("circle", {
      ...(assessment ? { "data-assessment": assessment } : {}),
      cx: n.x * scale,
      cy: n.y * scale,
      r: n.parent ? 2.5 : 4,
      fill: n.parent ? "var(--assessment, currentColor)" : "var(--ink)",
    });
  }
  return svg;
}
