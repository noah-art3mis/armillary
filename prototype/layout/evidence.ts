import { candidate } from "./constellation.ts";
import type { LayoutCards, LayoutTree, Pins, LayoutNode } from "./types.ts";
import { gap, crosses, distanceToSegment } from "./geometry.ts";

export function evidenceRings(
  graph: LayoutTree,
  cards: LayoutCards,
  pins: Pins,
) {
  const { nodes, root } = graph;
  root.x = root.y = 0;
  root.radius = (root.boxWidth ?? root.width) / 2;
  // Seed each ring in the clockwise order of its inner parents. Same-tier dependencies come first.
  const levels = Map.groupBy(
    nodes.filter((n) => n !== root),
    (n) => cards[n.id].tier!,
  );
  const radii: number[] = [];
  let radius = 0;
  const spacing =
    Math.max(...nodes.map((n) => Math.hypot(n.width, n.height))) + gap;
  for (const tier of [...levels.keys()].sort((a, b) => a - b)) {
    const level = levels.get(tier)!;
    const angleOf = (n: LayoutNode) => {
      const p = graph.byId.get(n.parent)!;
      if (cards[p.id].tier! >= tier) return 0;
      if (p === root) return Math.PI;
      return (Math.atan2(p.x, -p.y) + 2 * Math.PI) % (2 * Math.PI);
    };
    level.sort((a, b) => angleOf(a) - angleOf(b));
    const diameter = Math.max(
      ...level.map((n) => Math.hypot(n.width, n.height)),
    );
    const obstacle = Math.max(...level.map((n) => n.boxWidth ?? n.width)) / 2;
    for (const n of level) n.radius = obstacle;
    // Fit the widest measured label between neighbours, even on crowded rings.
    const chord =
      level.length === 1
        ? 0
        : (diameter + gap) / (2 * Math.sin(Math.PI / level.length));
    radius = Math.max(radius + spacing, chord);
    radii.push(radius);
    level.forEach((n, i) => {
      const angle = (2 * Math.PI * (i + 0.5)) / level.length;
      n.x = radius * Math.sin(angle);
      n.y = -radius * Math.cos(angle);
    });
  }
  improve(graph, cards, levels);
  if (pins.size) {
    // A streamed sibling can take the old position of a dragged node. Reserve
    // manual placements first and slide collisions out along their spoke.
    const placed = [root];
    for (const n of nodes) n.radius = Math.hypot(n.width, n.height) / 2;
    const rest = nodes.filter((n) => n !== root);
    rest.sort((a, b) => Number(pins.has(b.id)) - Number(pins.has(a.id)));
    for (const n of rest) {
      const pin = pins.get(n.id);
      if (pin) Object.assign(n, pin);
      if (
        placed.some(
          (p) =>
            Math.abs(p.x - n.x) < (p.width + n.width) / 2 &&
            Math.abs(p.y - n.y) < (p.height + n.height) / 2,
        )
      ) {
        const { x, y } = candidate(n, n, Math.atan2(n.y, n.x), placed);
        n.x = x;
        n.y = y;
      }
      placed.push(n);
    }
  }
  return radii;
}

type Edge = [LayoutNode, LayoutNode];

// Count only the links affected by a swap. Include shared citations and
// ignore the artificial parent used to position detached findings.
function improve(
  { nodes, byId }: LayoutTree,
  cards: LayoutCards,
  levels: Map<number, LayoutNode[]>,
) {
  const edges: Edge[] = [];
  for (const n of nodes) {
    const card = cards[n.id];
    for (const id of [
      card.detached ? undefined : n.parent,
      ...(card.otherParents ?? []),
    ]) {
      const parent = byId.get(id);
      if (parent) edges.push([parent, n]);
    }
  }
  function score(local: Edge[], moving?: LayoutNode) {
    let conflicts = 0,
      length = 0;
    for (const [a, b] of local) {
      length += Math.round(Math.hypot(a.x - b.x, a.y - b.y));
      for (const edge of edges) {
        const [c, d] = edge;
        // Links incident to both swapped nodes are visited twice.
        if (crosses(a, b, c, d)) conflicts += local.includes(edge) ? 0.5 : 1;
      }
      for (const n of nodes) {
        if (n !== a && n !== b && distanceToSegment(n, a, b) < n.radius)
          conflicts++;
      }
    }
    if (moving)
      for (const [a, b] of edges)
        if (
          a !== moving &&
          b !== moving &&
          distanceToSegment(moving, a, b) < moving.radius
        )
          conflicts++;
    return { conflicts, length };
  }
  function swap(a: LayoutNode, b: LayoutNode) {
    [a.x, b.x] = [b.x, a.x];
    [a.y, b.y] = [b.y, a.y];
  }
  function align(n: LayoutNode, level: LayoutNode[]) {
    const local = edges.filter((e) => e.includes(n));
    const radius = Math.hypot(n.x, n.y);
    let best = score(local, n);
    for (const [a, b] of local) {
      const to = n === a ? b : a;
      if (!to.parent) continue;
      const angle = Math.atan2(to.y, to.x);
      const x = radius * Math.cos(angle),
        y = radius * Math.sin(angle);
      if (
        level.some(
          (p) =>
            p !== n &&
            Math.hypot(p.x - x, p.y - y) <
              (Math.hypot(p.width, p.height) + Math.hypot(n.width, n.height)) /
                2 +
                gap,
        )
      )
        continue;
      const old = { x: n.x, y: n.y };
      n.x = x;
      n.y = y;
      const next = score(local, n);
      if (
        next.conflicts < best.conflicts ||
        (next.conflicts === best.conflicts && next.length < best.length)
      ) {
        best = next;
      } else Object.assign(n, old);
    }
  }
  // Each accepted swap strictly reduces conflicts, then whole-pixel length.
  let changed = true;
  while (changed) {
    changed = false;
    for (const level of levels.values()) {
      for (let i = 0; i < level.length; i++) {
        const j = (i + 1) % level.length;
        const a = level[i],
          b = level[j];
        const local = edges.filter(
          (edge) => edge.includes(a) || edge.includes(b),
        );
        const before = score(local);
        swap(a, b);
        const after = score(local);
        if (
          after.conflicts < before.conflicts ||
          (after.conflicts === before.conflicts && after.length < before.length)
        ) {
          level[i] = b;
          level[j] = a;
          changed = true;
        } else swap(a, b);
      }
    }
  }
  // Use free space to align related nodes along the same spoke.
  for (const level of levels.values()) for (const n of level) align(n, level);
}
