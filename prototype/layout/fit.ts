import type { LayoutTree } from "./types.ts";
export function fit(
  graph: LayoutTree,
  view: string,
  width: number,
  height: number,
) {
  const { nodes } = graph;
  const xs = [],
    ys = [];
  for (const n of nodes) {
    xs.push(n.x - n.width / 2, n.x + n.width / 2);
    ys.push(n.y - n.height / 2, n.y + n.height / 2);
    for (let i = 0; i < n.route.length; i += 2) {
      xs.push(n.route[i]);
      ys.push(n.route[i + 1]);
    }
  }
  if (view === "Constellation" && graph.root?.kind === "Main claim") {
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
    n.route = n.route.map((v, i) => v + (i % 2 ? dy : dx));
  }
  return { nodes, scale };
}
