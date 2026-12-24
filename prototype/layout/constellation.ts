import type { LayoutTree, LayoutNode, XY, Pins } from "./types.ts";
import { gap, crosses, distanceToSegment } from "./geometry.ts";
function spacing(a: LayoutNode, b: LayoutNode) {
  return a.radius + b.radius + gap;
}

// Walk a ray from the parent until the measured label clears every
// occupied disc. No shared radius or depth determines the destination.
export function candidate(
  parent: LayoutNode,
  node: LayoutNode,
  angle: number,
  placed: LayoutNode[],
) {
  const ux = Math.cos(angle),
    uy = Math.sin(angle);
  const intervals = [];
  for (const other of placed) {
    const dx = other.x - parent.x,
      dy = other.y - parent.y;
    const clearance = spacing(other, node);
    const span = clearance ** 2 - (dx * uy - dy * ux) ** 2;
    if (span <= 0) continue;
    const along = dx * ux + dy * uy;
    intervals.push([along - Math.sqrt(span), along + Math.sqrt(span)]);
  }
  let length = 0;
  for (const [start, end] of intervals.sort((a, b) => a[0] - b[0])) {
    if (start > length) break;
    length = Math.max(length, end);
  }
  return { x: parent.x + ux * length, y: parent.y + uy * length, length };
}

function obstructions(
  parent: LayoutNode,
  point: XY,
  radius: number,
  placed: LayoutNode[],
  byId: LayoutTree["byId"],
) {
  let hits = 0;
  for (const other of placed) {
    if (
      other !== parent &&
      distanceToSegment(other, parent, point) < other.radius
    )
      hits++;
    const a = byId.get(other.parent);
    if (
      a &&
      (crosses(parent, point, a, other) ||
        distanceToSegment(point, a, other) < radius)
    )
      hits++;
  }
  return hits;
}

// Only earlier discoveries affect a new position. Prefer clear sightlines,
// then short links close to the branch's natural direction.
export function spread(
  { order, root, byId, verdict }: LayoutTree,
  view: string,
  placements: Pins,
  portrait: boolean,
) {
  const placed: LayoutNode[] = [];
  const radial = view === "Radial";
  const axis = portrait ? Math.PI / 2 : 0;
  for (const node of order) {
    node.radius = Math.hypot(node.width, node.height) / 2;
    const parent = byId.get(node.parent)!;
    const pin = placements.get(node.id);
    if (node === root) node.x = node.y = 0;
    else if (
      pin &&
      placed.every(
        (p) => Math.hypot(p.x - pin.x, p.y - pin.y) >= p.radius + node.radius,
      ) &&
      !obstructions(parent, pin, node.radius, placed, byId)
    ) {
      node.x = pin.x;
      node.y = pin.y;
    } else if (node === verdict && !radial) {
      node.x = root.x;
      node.y = root.y - candidate(root, node, -Math.PI / 2, placed).length;
    } else {
      const sibling = parent.children.indexOf(node);
      const outward = parent === root ? axis : Math.atan2(parent.y, parent.x);
      const heading =
        outward +
        (radial ? 0 : ((node.depth % 2 ? 1 : -1) * Math.PI) / 5) +
        sibling * Math.PI * (3 - Math.sqrt(5));
      let best;
      const step = Math.PI / 12;
      for (let i = 0; i * step < 2 * Math.PI; i++) {
        const angle = heading + i * step;
        const point = candidate(parent, node, angle, placed);
        const hits = obstructions(parent, point, node.radius, placed, byId);
        const cost =
          point.length + node.radius * (1 - Math.cos(angle - heading));
        if (
          !best ||
          hits < best.hits ||
          (hits === best.hits && cost < best.cost)
        )
          best = { ...point, hits, cost };
        if (i === 0 && hits === 0 && point.length === spacing(node, parent))
          break;
      }
      node.x = best!.x;
      node.y = best!.y;
    }
    placed.push(node);
  }
}
