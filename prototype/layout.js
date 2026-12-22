// Only discovery parents affect geometry. Other relationships stay in Connections.
function tree(records, sizes) {
  const nodes = sizes.map((item) => ({
    ...item,
    parent: records[item.id].parent,
    children: [],
    route: [],
  }));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (const node of nodes) {
    const parent = byId.get(records[node.id].parent);
    parent?.children.push(node);
  }
  const root = nodes.find((n) => !records[n.id].parent);
  const order = [];
  function visit(n) {
    if (n.depth !== undefined) return;
    const parent = byId.get(n.parent);
    if (parent) visit(parent);
    n.depth = parent ? parent.depth + 1 : 0;
    order.push(n);
  }
  for (const node of nodes) visit(node);
  const groups = Map.groupBy(
    nodes.filter((n) => n !== root),
    (n) => records[n.id].thread,
  );
  return {
    nodes,
    root,
    order,
    byId,
    groups,
    threaded: nodes.some((n) => records[n.id].thread),
  };
}

// The main fork shares a horizontal connector. Each branch owns a column,
// with one indented line per generation so descendants stay beside their parent.
// A discovery can be cited from several threads. It keeps its original column.
function columns({ root, nodes, groups, byId }) {
  const stride = Math.max(...nodes.map((n) => n.width)) + 68;
  root.x = 0;
  root.y = 0;
  const bus = root.height / 2 + 26;
  for (const [i, column] of [...groups.values()].entries()) {
    let y = bus + 26;
    for (const node of column) {
      node.x = i * stride;
      node.y = y + node.height / 2;
      y += node.height + 22;
    }
  }
  for (const column of groups.values()) {
    for (const [i, node] of column.entries()) {
      const parent = byId.get(node.parent);
      if (parent === column[i - 1]) continue;
      const left = node.x - stride / 2 + 14;
      if (parent === root) {
        node.route =
          i === 0
            ? [root.x, bus, node.x, bus]
            : [root.x, bus, left, bus, left, node.y];
      } else if (parent.x === node.x) {
        const right = node.x + stride / 2 - 14;
        node.route = [right, parent.y, right, node.y];
      } else {
        const right = parent.x + stride / 2 - 14;
        node.route = [right, parent.y, right, bus, left, bus, left, node.y];
      }
    }
  }
}

// Reserve a card's lane when it appears. Adding a leaf to an earlier
// branch must not switch the whole tree from rows to stacked columns.
function pyramid({ order, root, byId }) {
  const rows = Map.groupBy(order, (n) => n.depth);
  let top = 0;
  for (const row of rows.values()) {
    const height = Math.max(...row.map((n) => n.height));
    const occupied = [];
    for (const n of row) {
      const parent = byId.get(n.parent);
      n.y = top + height / 2;
      n.x = parent?.x ?? 0;
      for (const other of occupied) {
        const clearance = (other.width + n.width) / 2 + 24;
        if (Math.abs(n.x - other.x) < clearance) n.x = other.x + clearance;
      }
      occupied.push(n);
      occupied.sort((a, b) => a.x - b.x);
      if (n !== root) n.route = [parent.x, top - 14, n.x, top - 14];
    }
    top += height + 28;
  }
}

function side(a, b, p) {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}
function crosses(a, b, c, d) {
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

function distanceToSegment(p, a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const t = Math.max(
    0,
    Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)),
  );
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

function spacing(a, b) {
  return a.radius + b.radius + 12;
}

// Walk a ray from the parent until the measured label clears every
// occupied disc. No shared radius or depth determines the destination.
function candidate(parent, node, angle, placed) {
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

function obstructions(parent, point, radius, placed, byId) {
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
function spread({ order, root, byId }, view, placements, portrait) {
  const placed = [];
  const radial = view === "Radial";
  const axis = portrait ? Math.PI / 2 : 0;
  for (const node of order) {
    node.radius = Math.hypot(node.width, node.height) / 2;
    const parent = byId.get(node.parent);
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
      node.x = best.x;
      node.y = best.y;
    }
    placed.push(node);
  }
}
// Each workbench keeps its last geometry across streamed updates. Text and
// status affect the layout only through the dimensions measured by the view.
export function createLayout() {
  let key, geometry;
  return (records, view, sizes, width, height, placements = new Map()) => {
    const next = JSON.stringify([
      view,
      width,
      height,
      [...placements],
      sizes.map(({ id, width, height }) => {
        const { parent, thread, kind } = records[id];
        return [id, width, height, parent, thread, kind];
      }),
    ]);
    if (next !== key) {
      geometry = arrange(records, view, sizes, width, height, placements);
      key = next;
    }
    return geometry;
  };
}

export function arrange(
  records,
  view,
  sizes,
  width,
  height,
  placements = new Map(),
) {
  const graph = tree(records, sizes);
  if (view === "Pyramid") {
    if (graph.threaded) columns(graph);
    else pyramid(graph);
  } else spread(graph, view, placements, width < height);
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
