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
  return { nodes, root, leaves };
}

// The main fork shares a horizontal connector. Each branch owns a column,
// with one indented line per generation so descendants stay beside their parent.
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

// Both circular layouts keep a branch's leaf interval intact. Only the
// rotation changes. Edges turn between rings, outside the measured labels.
function rings({ nodes, root, leaves }, turn) {
  const pivot = root.children.length === 1 ? root.children[0] : root;
  const diameter =
    Math.max(...nodes.map((n) => Math.hypot(n.width, n.height))) + 14;
  const step = diameter * 1.25;
  const angle = (2 * Math.PI) / leaves;
  const radius = Math.max(
    step,
    (leaves * diameter) / (2 * Math.PI) + diameter / 2,
  );
  const polar = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
  root.x = pivot.x = pivot.y = 0;
  if (pivot === root) root.y = 0;
  else root.y = -diameter;
  function place(node, parent) {
    const level = node.depth - pivot.depth;
    node.angle = node.lane * angle - Math.PI / 2 + (level - 1) * turn;
    node.radius = radius + (level - 1) * step + (pivot === root ? 0 : diameter);
    [node.x, node.y] = polar(node.radius, node.angle);
    if (parent !== pivot) {
      const delta = node.angle - parent.angle;
      const count =
        Math.ceil(((Math.abs(delta) * node.radius) / diameter) * 6) + 1;
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        const r = parent.radius + diameter / 2 + (step - diameter) * t;
        node.route.push(...polar(r, parent.angle + delta * t));
      }
    }
    for (const child of node.children) place(child, node);
  }
  for (const child of pivot.children) place(child, pivot);
}

export function arrange(records, view, sizes, width, height) {
  const graph = tree(records, sizes);
  if (view === "Pyramid") pyramid(graph, width, height);
  else rings(graph, view === "Radial" ? 0 : 0.65);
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
