import type { XY, LayoutNode, LayoutTree } from "./types.ts";
import { gap, crosses, side } from "./geometry.ts";
// Dense forks sometimes leave no clear straight spoke. Keep discoveries in
// place and route only obstructed links around the measured label boxes.
export function routeConstellation({ order, byId }: LayoutTree) {
  const boxes = order.map((node) => ({
    node,
    x: node.x,
    y: node.y,
    width: node.width + gap / 2,
    height: node.height + gap / 2,
  }));
  const corners: XY[] = [];
  for (const n of boxes) {
    for (const x of [n.x - n.width / 2, n.x + n.width / 2])
      for (const y of [n.y - n.height / 2, n.y + n.height / 2])
        corners.push({ x, y });
  }
  const edges: [XY, XY][] = [];
  function clear(a: XY, b: XY, from: LayoutNode, to: LayoutNode) {
    for (const n of boxes) {
      if (n.node === from || n.node === to) continue;
      // Separating axes for a segment and an axis-aligned rectangle.
      if (
        Math.abs(a.x + b.x - 2 * n.x) >= n.width + Math.abs(a.x - b.x) ||
        Math.abs(a.y + b.y - 2 * n.y) >= n.height + Math.abs(a.y - b.y)
      )
        continue;
      if (
        2 * Math.abs(side(a, b, n)) <
        n.width * Math.abs(b.y - a.y) + n.height * Math.abs(b.x - a.x)
      )
        return false;
    }
    return true;
  }
  function blocked(a: XY, b: XY) {
    return edges.some(([c, d]) => crosses(a, b, c, d));
  }
  function detour(from: LayoutNode, to: LayoutNode, avoidCrossings: boolean) {
    const pending = new Set([...corners, to]);
    const distance = new Map<XY, number>([[from, 0]]);
    const previous = new Map<XY, XY>();
    let a: XY | undefined = from;
    while (a) {
      if (a === to) {
        const path = [];
        for (let p: XY = to; p !== from; p = previous.get(p)!) path.push(p);
        return path.reverse();
      }
      pending.delete(a);
      let best = Infinity,
        next;
      for (const b of pending) {
        const cost = distance.get(a)! + Math.hypot(b.x - a.x, b.y - a.y);
        if (
          cost < (distance.get(b) ?? Infinity) &&
          clear(a, b, from, to) &&
          (!avoidCrossings || !blocked(a, b))
        ) {
          distance.set(b, cost);
          previous.set(b, a);
        }
        const score =
          (distance.get(b) ?? Infinity) + Math.hypot(b.x - to.x, b.y - to.y);
        if (score < best) {
          best = score;
          next = b;
        }
      }
      a = next;
    }
  }
  for (const node of order) {
    const parent = byId.get(node.parent);
    if (!parent) continue;
    if (clear(parent, node, parent, node) && !blocked(parent, node)) {
      edges.push([parent, node]);
      continue;
    }
    const path = detour(parent, node, true) ??
      detour(parent, node, false) ?? [node];
    let last: XY = parent;
    for (const p of path) {
      edges.push([last, p]);
      if (p !== node) node.route.push(p.x, p.y);
      last = p;
    }
  }
}
