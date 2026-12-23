// Only discovery parents affect geometry. Other relationships stay in Connections.
function tree(records, sizes) {
  const nodes = sizes.map((item) => ({
    ...item,
    kind: records[item.id].kind,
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
  const verdict = root?.children.findLast(
    (n) => n.kind === "Verdict" && !records[n.id].inactive,
  );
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
    verdict,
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
function pyramid({ order, root, byId, verdict }) {
  // Work in discovery order. A later sibling must not reverse the direction
  // in which an existing fork has already grown.
  // Reserve one lane per set of sibling passages, even when findings
  // appear between passages in the event stream.
  // Between adjacent stacks, leave equal space on either side of both lines.
  const railGap = 12;
  const rowGap = 36;
  const passageGap = 28;
  if (verdict) {
    // Mirror the verdict's whole subtree above the claim, including its rails.
    const above = new Set([verdict]);
    for (const node of order)
      if (above.has(byId.get(node.parent))) above.add(node);
    pyramid({ order: [...above], root: verdict, byId });
    for (const node of above) {
      node.y = -rowGap - node.y;
      node.route = node.route.map((v, i) => (i % 2 ? -rowGap - v : v));
    }
    order = order.filter((node) => !above.has(node));
  }
  const stacks = new Map();
  for (const parent of order) {
    if (parent.kind !== "Source") continue;
    const items = parent.children.filter((n) => n.kind === "Evidence");
    if (items.length < 2) continue;
    const stack = {
      items,
      width: Math.max(...items.map((n) => n.width)),
      height:
        items.reduce((h, n) => h + n.height, 0) +
        passageGap * (items.length - 1),
    };
    for (const n of items) stacks.set(n, stack);
  }
  const rows = new Map();
  for (const node of order) {
    const stack = stacks.get(node);
    if (stack && stack.items[0] !== node) {
      node.x = stack.items[0].x;
      continue;
    }
    if (!rows.has(node.depth)) rows.set(node.depth, []);
    const row = rows.get(node.depth);
    const parent = node === root ? undefined : byId.get(node.parent);
    node.x = parent?.x ?? 0;
    if (parent) {
      const above = rows.get(parent.depth);
      const growLeft =
        above.some((n) => n.x > parent.x) && !above.some((n) => n.x < parent.x);
      const direction = growLeft ? -1 : 1;
      for (const other of growLeft ? row.toReversed() : row) {
        const clearance =
          ((stacks.get(other) ?? other).width + (stack ?? node).width) / 2 +
          3 * railGap;
        if (Math.abs(node.x - other.x) < clearance)
          node.x = other.x + direction * clearance;
      }
    }
    row.push(node);
    row.sort((a, b) => a.x - b.x);
  }

  let top = 0;
  for (const row of rows.values()) {
    const height = Math.max(...row.map((n) => (stacks.get(n) ?? n).height));
    const junctions = new Map();
    // Interior forks can outgrow the gap between neighbours. Give overlapping
    // horizontal connectors separate tracks within the existing row gutter.
    const tracks = [];
    for (const [id, children] of Map.groupBy(row, (n) => n.parent)) {
      if (children[0] === root) continue;
      const parent = byId.get(id);
      const left = Math.min(parent.x, children[0].x);
      const right = Math.max(parent.x, children.at(-1).x);
      let track = 0;
      while (
        tracks[track]?.some(([start, end]) => start <= right && left <= end)
      )
        track++;
      (tracks[track] ??= []).push([left, right]);
      junctions.set(id, track);
    }
    for (const node of row) {
      node.y = top + height / 2;
      if (node === root) continue;
      const junction =
        top - (rowGap * (junctions.get(node.parent) + 1)) / (tracks.length + 1);
      const parent = byId.get(node.parent);
      const from = stacks.get(parent);
      const start = from ? parent.x + from.width / 2 + railGap : parent.x;
      const route = from
        ? [start, parent.y, start, junction]
        : [start, junction];
      const stack = stacks.get(node);
      if (!stack) {
        node.route = [...route, node.x, junction];
        continue;
      }
      const left = node.x - stack.width / 2 - railGap;
      let y = top;
      for (const passage of stack.items) {
        passage.y = y + passage.height / 2;
        passage.route = [...route, left, junction, left, passage.y];
        y += passage.height + passageGap;
      }
    }
    top += height + rowGap;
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

const gap = 12;
function spacing(a, b) {
  return a.radius + b.radius + gap;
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
function spread({ order, root, byId, verdict }, view, placements, portrait) {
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
      node.x = best.x;
      node.y = best.y;
    }
    placed.push(node);
  }
}
// Dense forks sometimes leave no clear straight spoke. Keep discoveries in
// place and route only obstructed links around the measured label boxes.
function routeConstellation({ order, byId }) {
  const boxes = order.map((node) => ({
    node,
    x: node.x,
    y: node.y,
    width: node.width + gap / 2,
    height: node.height + gap / 2,
  }));
  const corners = [];
  for (const n of boxes) {
    for (const x of [n.x - n.width / 2, n.x + n.width / 2])
      for (const y of [n.y - n.height / 2, n.y + n.height / 2])
        corners.push({ x, y });
  }
  const edges = [];
  function clear(a, b, from, to) {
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
  function blocked(a, b) {
    return edges.some(([c, d]) => crosses(a, b, c, d));
  }
  function detour(from, to, avoidCrossings) {
    const pending = new Set([...corners, to]);
    const distance = new Map([[from, 0]]);
    const previous = new Map();
    let a = from;
    while (a) {
      if (a === to) {
        const path = [];
        for (let p = to; p !== from; p = previous.get(p)) path.push(p);
        return path.reverse();
      }
      pending.delete(a);
      let best = Infinity,
        next;
      for (const b of pending) {
        const cost = distance.get(a) + Math.hypot(b.x - a.x, b.y - a.y);
        if (
          cost < (distance.get(b) ?? Infinity) &&
          clear(a, b, from, to) &&
          (!avoidCrossings || !blocked(a, b))
        ) {
          distance.set(b, cost);
          previous.set(b, a);
        }
        const score = distance.get(b) + Math.hypot(b.x - to.x, b.y - to.y);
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
    let last = parent;
    for (const p of path) {
      edges.push([last, p]);
      if (p !== node) node.route.push(p.x, p.y);
      last = p;
    }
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
        const { parent, thread, kind, inactive } = records[id];
        return [id, width, height, parent, thread, kind, inactive];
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
  if (view === "Constellation") routeConstellation(graph);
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
