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
  let leaves = 0;
  function visit(n, depth) {
    n.depth = depth;
    const start = leaves;
    for (const child of n.children) visit(child, depth + 1);
    if (!n.children.length) leaves++;
    n.lane = (start + leaves) / 2;
  }
  visit(root, 0);
  const groups = Map.groupBy(
    nodes.filter((n) => n !== root),
    (n) => records[n.id].thread,
  );
  return {
    nodes,
    root,
    leaves,
    groups,
    threaded: nodes.some((n) => records[n.id].thread),
  };
}

// The main fork shares a horizontal connector. Each branch owns a column,
// with one indented line per generation so descendants stay beside their parent.
// A discovery can be cited from several threads. It keeps its original column.
function columns({ root, nodes, groups }) {
  const stride = Math.max(...nodes.map((n) => n.width)) + 68;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  root.x = (stride * (groups.size - 1)) / 2;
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

function pyramid({ nodes, root, leaves }, width, height) {
  const card = Math.max(...nodes.map((n) => n.width));
  const row = Math.max(...nodes.map((n) => n.height)) + 28;
  const depth = Math.max(...nodes.map((n) => n.depth));
  const indent = 18;
  const stride = card + indent * (depth + 2);
  const pivot = root.children.length === 1 ? root.children[0] : root;
  const columns = Math.max(
    1,
    Math.ceil(Math.sqrt((nodes.length * row * width) / (stride * height))),
  );
  if (leaves <= columns) {
    for (const n of nodes) {
      n.x = n.lane * (card + 24);
      n.y = n.depth * row;
      for (const child of n.children)
        child.route = [
          n.x,
          n.y + row / 2,
          child.lane * (card + 24),
          n.y + row / 2,
        ];
    }
    return;
  }
  const heights = Array(Math.min(columns, pivot.children.length)).fill(0);
  const middle = ((heights.length - 1) * stride) / 2;
  root.x = pivot.x = middle;
  root.y = 0;
  pivot.y = pivot.depth * row;
  function stack(n, column, parent) {
    n.x = column * stride + (n.depth - pivot.depth - 1) * indent;
    n.y = pivot.y + row * (1 + heights[column]++);
    const rail = n.x - card / 2 - indent;
    const junction = parent === pivot ? pivot.y + row / 2 : parent.y + row / 2;
    n.route = [parent.x, junction, rail, junction, rail, n.y];
    for (const child of n.children) stack(child, column, n);
  }
  for (const child of pivot.children)
    stack(child, heights.indexOf(Math.min(...heights)), pivot);
}

// A ring is a spatial choice, independent of how many hops led to a node.
// Allocate neighbouring slots to a branch, measuring clearance with labels.
function rings({ nodes, root }, records, view, placements, portrait) {
  const center =
    nodes.find((n) => records[n.id].kind === "Main claim") ??
    (root.children.length === 1 ? root.children[0] : root);
  center.x = center.y = center.radius = 0;
  const diameter =
    Math.max(...nodes.map((n) => Math.hypot(n.width, n.height))) + 14;
  const tau = 2 * Math.PI;
  const levels = new Map();
  function add(node, level) {
    const ring = levels.get(level) ?? [];
    levels.set(level, ring);
    ring.push(node);
  }
  const ordered = [];
  function visit(node) {
    if (node !== center && node !== root) ordered.push(node);
    for (const child of node.children) visit(child);
  }
  visit(root);
  if (center !== root) {
    root.x = 0;
    root.y = -diameter;
    root.radius = diameter;
  }
  const movable = new Map(ordered.map((n) => [n.id, n]));
  for (const [id, move] of placements) {
    if (movable.has(id)) add(movable.get(id), move.level);
  }
  let level = 1;
  for (const node of ordered) {
    if (placements.has(node.id)) continue;
    // Leave breathing room between measured discs, including diagonal labels.
    while (
      (levels.get(level)?.length ?? 0) >= Math.floor((tau * level) / Math.SQRT2)
    )
      level++;
    add(node, level);
  }
  let last = 0;
  const radii = [];
  for (const [level, ring] of [...levels].sort(([a], [b]) => a - b)) {
    const gap = center === root ? 0 : Math.PI / 3;
    const angle = (tau - gap) / ring.length;
    // Grow the circle if the user moves more labels onto it than will fit.
    const radius = Math.max(
      level * diameter,
      last + diameter,
      ring.length > 1 ? diameter / (2 * Math.sin(angle / 2)) : 0,
    );
    while (radii.length < level - 1) radii.push((radii.at(-1) ?? 0) + diameter);
    radii.push(radius);
    last = radius;
    const stagger = view === "Constellation" ? 0.65 : 0;
    const offset = gap
      ? -Math.PI / 2 + gap / 2 + angle * (0.5 + stagger / 2)
      : (portrait ? -Math.PI / 2 : 0) +
        stagger / level +
        (level === 1 ? Math.PI / 4 : 0);
    const pinned = ring.findLast((n) => placements.has(n.id));
    const requested = pinned
      ? placements.get(pinned.id).angle - ring.indexOf(pinned) * angle
      : offset;
    // Reserve the source sector where a submitted document precedes the claim.
    const rotation = gap ? offset : requested;
    if (gap && pinned) {
      const shift =
        ((Math.round((requested - offset) / angle) % ring.length) +
          ring.length) %
        ring.length;
      ring.unshift(...ring.splice(ring.length - shift));
    }
    for (const [i, n] of ring.entries()) {
      n.level = level;
      n.angle = rotation + i * angle;
      n.radius = radius;
      n.x = radius * Math.cos(n.angle);
      n.y = radius * Math.sin(n.angle);
    }
  }
  untangle(
    nodes,
    new Set(ordered.filter((n) => !placements.has(n.id))),
    diameter,
  );
  return radii;
}
// Ring slots are fixed, but discovery order alone can interleave two branches.
// Try nearest-parent placement first, then keep swaps that remove crossings.
function untangle(nodes, movable, diameter) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const clearance =
    Math.max(...nodes.map((n) => Math.hypot(n.width, n.height))) / 2 + 2;
  function measure(edges = nodes, retained = []) {
    routeRings(nodes, diameter, byId, edges, clearance);
    const segments = retained.slice(),
      conflicts = new Set();
    const pairs = [];
    for (const end of edges) {
      const start = byId.get(end.parent);
      if (!start) continue;
      let a = start;
      for (let i = 0; i <= end.route.length; i += 2) {
        const b =
          i === end.route.length
            ? end
            : { x: end.route[i], y: end.route[i + 1] };
        for (const s of segments) {
          if (s.end === end || !crosses(a, b, s.a, s.b)) continue;
          pairs.push([end, s.end]);
          for (const n of [end, s.end, start, s.start])
            if (movable.has(n)) conflicts.add(n);
        }
        segments.push({ a, b, start, end });
        a = b;
      }
    }
    return { count: pairs.length, conflicts, pairs, segments };
  }
  function swap(a, b) {
    for (const key of ["level", "angle", "radius", "x", "y"])
      [a[key], b[key]] = [b[key], a[key]];
  }
  const baseline = measure();
  if (!baseline.count) return;
  const free = [...movable],
    original = free.map(({ level, angle, radius, x, y }) => ({
      level,
      angle,
      radius,
      x,
      y,
    }));
  for (const [i, n] of free.entries()) {
    const parent = byId.get(n.parent);
    let best = n;
    const distance = (p) => Math.hypot(p.x - parent.x, p.y - parent.y);
    for (let j = i + 1; j < free.length; j++)
      if (distance(free[j]) < distance(best) - 1e-7) best = free[j];
    if (best !== n) swap(n, best);
  }
  let best = measure();
  if (best.count > baseline.count) {
    free.forEach((node, i) => Object.assign(node, original[i]));
    best = measure();
  }
  while (best.count) {
    let next;
    for (const a of best.conflicts) {
      // Try swaps on the intersecting branches and their immediate children.
      const nearby = new Set();
      for (const [u, v] of best.pairs) {
        const ends = [u, v, byId.get(u.parent), byId.get(v.parent)];
        if (!ends.includes(a)) continue;
        for (const n of ends) {
          nearby.add(n);
          for (const child of n.children) nearby.add(child);
        }
      }
      for (const b of movable) {
        if (!nearby.has(b)) continue;
        if (a === b) continue;
        // Every slot reserves the same disc, so a swap only moves incident links.
        const edges = new Set([a, b, ...a.children, ...b.children]);
        const before = best.pairs.filter(
          ([u, v]) => edges.has(u) || edges.has(v),
        ).length;
        const retained = best.segments.filter((s) => !edges.has(s.end));
        swap(a, b);
        if (measure(edges, retained).count < before) {
          next = measure();
          break;
        }
        swap(a, b);
      }
      if (next) break;
    }
    if (!next) {
      measure();
      break;
    }
    best = next;
  }
}
function side(a, b, p) {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}
function crosses(a, b, c, d) {
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

// A chord can run straight through the claim or an unrelated inner ring.
// Bend towards the nearer side of each obstructing disc in travel order.
function routeRings(nodes, diameter, byId, edges, r) {
  for (const end of edges) {
    end.route = [];
    const start = byId.get(end.parent);
    if (!start) continue;
    const dx = end.x - start.x,
      dy = end.y - start.y;
    const length = Math.hypot(dx, dy);
    const ux = dx / length,
      uy = dy / length;
    const bends = [];
    for (const n of nodes) {
      if (n === start || n === end) continue;
      const x = n.x - start.x,
        y = n.y - start.y;
      const along = x * ux + y * uy,
        side = y * ux - x * uy;

      if (along <= 0 || along >= length || Math.abs(side) > r) continue;
      // Leave room for the incoming and outgoing tangents at minimum spacing.
      const offset =
        ((side > 0 ? -1 : 1) * r) / Math.sqrt(1 - (r / diameter) ** 2);
      bends.push({ along, x: n.x - uy * offset, y: n.y + ux * offset });
    }
    for (const bend of bends.sort((a, b) => a.along - b.along))
      end.route.push(bend.x, bend.y);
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
  let radii = [];
  const graph = tree(records, sizes);
  if (view === "Pyramid") {
    if (graph.threaded) columns(graph);
    else pyramid(graph, width, height);
  } else radii = rings(graph, records, view, placements, width < height);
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
  const orbits = radii.map((r) => ({ cx: dx, cy: dy, r }));
  return { nodes, scale, orbits };
}
