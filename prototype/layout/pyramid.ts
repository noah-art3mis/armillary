import type { LayoutTree, LayoutNode } from "./types.ts";
// The main fork shares a horizontal connector. Each branch owns a column,
// with one indented line per generation so descendants stay beside their parent.
// A discovery can be cited from several threads. It keeps its original column.
export function columns({ root, nodes, groups, byId }: LayoutTree) {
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
      const parent = byId.get(node.parent)!;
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
export function pyramid({
  order,
  root,
  byId,
  verdict,
}: Pick<LayoutTree, "order" | "root" | "byId" | "verdict">) {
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
      if (above.has(byId.get(node.parent)!)) above.add(node);
    pyramid({ order: [...above], root: verdict, byId });
    for (const node of above) {
      node.y = -rowGap - node.y;
      node.route = node.route.map((v, i) => (i % 2 ? -rowGap - v : v));
    }
    order = order.filter((node) => !above.has(node));
  }
  const stacks = new Map<
    LayoutNode,
    { items: LayoutNode[]; width: number; height: number }
  >();
  function stackColumn(items: LayoutNode[]) {
    if (items.length < 2) return;
    const stack = {
      items,
      width: Math.max(...items.map((n) => n.width)),
      height:
        items.reduce((h, n) => h + n.height, 0) +
        passageGap * (items.length - 1),
    };
    for (const n of items) stacks.set(n, stack);
  }
  for (const parent of order)
    if (parent.kind === "Source")
      stackColumn(parent.children.filter((n) => n.kind === "Evidence"));
  // Keep discovery order even when consecutive findings cite different assertions.
  const findings = order.filter(
    (n) => n.kind === "Finding" && byId.get(n.parent)?.kind === "Evidence",
  );
  for (const items of Map.groupBy(findings, (n) => {
    const parent = byId.get(n.parent)!;
    return stacks.get(parent) ?? parent;
  }).values())
    stackColumn(items);
  const rows = new Map<number, LayoutNode[]>();
  for (const node of order) {
    const stack = stacks.get(node);
    if (stack && stack.items[0] !== node) {
      node.x = stack.items[0].x;
      continue;
    }
    if (!rows.has(node.depth)) rows.set(node.depth, []);
    const row = rows.get(node.depth)!;
    const parent = node === root ? undefined : byId.get(node.parent);
    node.x = parent?.x ?? 0;
    if (parent) {
      const above = rows.get(parent.depth)!;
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
    const junctions = new Map<string | undefined, number>();
    // Interior forks can outgrow the gap between neighbours. Give overlapping
    // horizontal connectors separate tracks within the existing row gutter.
    const tracks: [number, number][][] = [];
    for (const [id, children] of Map.groupBy(row, (n) => n.parent)) {
      if (children[0] === root) continue;
      const parent = byId.get(id)!;
      const left = Math.min(parent.x, children[0].x);
      const right = Math.max(parent.x, children.at(-1)!.x);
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
        top -
        (rowGap * (junctions.get(node.parent)! + 1)) / (tracks.length + 1);
      const parent = byId.get(node.parent)!;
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
        const origin = byId.get(passage.parent)!;
        const incoming = from ? [start, origin.y, start, junction] : route;
        passage.route = [...incoming, left, junction, left, passage.y];
        y += passage.height + passageGap;
      }
    }
    top += height + rowGap;
  }
}
