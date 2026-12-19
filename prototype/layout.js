// Only discovery parents determine placement. A citation between branches
// should never pull a result away from the search that found it.
function tree(records) {
  const nodes = Object.entries(records).map(([id, item]) => ({
    id,
    parent: item.parent,
    children: [],
  }));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (const n of nodes) if (n.parent) byId.get(n.parent).children.push(n);
  const root = nodes.find((n) => !n.parent);
  let leaves = 0,
    depth = 0;
  function visit(node, level) {
    node.depth = level;
    depth = Math.max(depth, level);
    const first = leaves;
    for (const child of node.children) visit(child, level + 1);
    if (!node.children.length) leaves++;
    node.lane = (first + leaves) / 2;
    node.span = leaves - first;
  }
  visit(root, 0);
  return { nodes, root, leaves, depth };
}

function pyramid({ nodes, leaves, depth }, width) {
  return {
    anchors: Object.fromEntries(
      nodes.map((n) => [
        n.id,
        [(100 * n.lane) / leaves, (100 * (n.depth + 0.5)) / (depth + 1)],
      ]),
    ),
    minHeight: (depth + 1) * (width <= 640 ? 166 : 140),
  };
}

// Start a new strand only at a fork. A question, search and result in
// sequence stay on the same strand, regardless of their event types.
function strands(root) {
  const pivot = root.children.length === 1 ? root.children[0] : root;
  const points = [];
  const split = Math.ceil(pivot.children.length / 2);
  for (const direction of [-1, 1]) {
    const side =
      direction < 0
        ? pivot.children.slice(0, split)
        : pivot.children.slice(split);
    if (!side.length) continue;
    const span = side.reduce((sum, n) => sum + n.span, 0);
    const middle = side[0].lane - side[0].span / 2 + span / 2;
    function visit(node) {
      points.push({
        id: node.id,
        direction,
        step: node.depth - pivot.depth,
        offset: node.lane - middle,
        span,
      });
      node.children.forEach(visit);
    }
    side.forEach(visit);
  }
  return { points, pivot };
}

// Wrap the strands around the source. Adjacent leaves share the arc
// allotted to their branch, so siblings never land on the same point.
function radial({ root, depth }) {
  const { points, pivot } = strands(root);
  const anchors = { [root.id]: [50, 50] };
  if (pivot !== root) anchors[pivot.id] = [50, 13];
  const steps = depth - pivot.depth;
  for (const { id, direction, step, offset, span } of points) {
    const phase = (step - 1) / Math.max(1, steps - 1);
    const angle = (phase - 0.5) * Math.PI * 0.53;
    const radius = 34 * Math.cos(angle);
    anchors[id] = [
      50 + direction * radius + (offset * 44) / span,
      50 + 45 * Math.sin(angle),
    ];
  }
  return { anchors, minHeight: steps * 170 };
}

// Unfold chains along the long side of the viewport. Each fork gets its own
// interval across that axis. The source sits off the main claim's spine.
function constellation({ root }, width, height) {
  const { points, pivot } = strands(root);
  const raw = new Map([
    [root.id, [0, -1.4]],
    [pivot.id, [0, 0]],
  ]);
  for (const { id, direction, step, offset } of points)
    raw.set(id, [step * direction, step * 0.24 + offset * 1.55]);
  const coords = [...raw.values()];
  const min = Math.min(...coords.map((p) => p[0])),
    max = Math.max(...coords.map((p) => p[0]));
  const low = Math.min(...coords.map((p) => p[1])),
    high = Math.max(...coords.map((p) => p[1]));
  const slots = max - min + 1;
  const vertical = height > width || width < slots * 110;
  const anchors = {};
  for (const [id, [along, cross]] of raw) {
    const a = (along - min + 0.5) / slots;
    const b = (cross - low + 0.55) / (high - low + 1.1);
    anchors[id] = vertical ? [9 + 82 * b, 100 * a] : [100 * a, 100 * b];
  }
  return { anchors, minHeight: vertical ? slots * 84 : 0 };
}

export function positions(records, view, width, height) {
  return { Pyramid: pyramid, Radial: radial, Constellation: constellation }[
    view
  ](tree(records), width, height);
}
