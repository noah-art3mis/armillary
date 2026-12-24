import type { LayoutTree } from "./types.ts";
export function fit(
  graph: LayoutTree,
  view: string,
  width: number,
  height: number,
  rings: number[] = [],
) {
  const { nodes } = graph;
  const xs = [],
    ys = [];
  for (const n of nodes) {
    xs.push(n.x - n.width / 2, n.x + n.width / 2);
    ys.push(n.y - n.height / 2, n.y + n.height / 2);
    for (const route of [n.route, ...(n.otherRoutes?.values() ?? [])])
      for (let i = 0; i < route.length; i += 2) {
        xs.push(route[i]);
        ys.push(route[i + 1]);
      }
  }
  if (rings.length) {
    const r = rings.at(-1)!;
    xs.push(-r, r);
    ys.push(-r, r);
  }
  if (
    rings.length ||
    (view === "Constellation" && graph.root?.kind === "Main claim")
  ) {
    // Mirror the extents around the claim so fitting never crops a long branch.
    xs.push(-Math.min(...xs), -Math.max(...xs));
    ys.push(-Math.min(...ys), -Math.max(...ys));
  }
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...ys),
    bottom = Math.max(...ys);
  const scale = Math.min(
    1,
    width / ((right - left) * 1.15),
    height / ((bottom - top) * 1.15),
  );
  const dx = width / (2 * scale) - (left + right) / 2,
    dy = height / (2 * scale) - (top + bottom) / 2;
  for (const n of nodes) {
    n.x += dx;
    n.y += dy;
    for (const route of [n.route, ...(n.otherRoutes?.values() ?? [])])
      for (let i = 0; i < route.length; i++) route[i] += i % 2 ? dy : dx;
  }
  return { nodes, scale };
}
