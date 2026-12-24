import type { LayoutCards, Size, LayoutTree, LayoutNode } from "./types.ts";
// Only discovery parents affect geometry. Other relationships stay in Connections.
export function tree(records: LayoutCards, sizes: Size[]): LayoutTree {
  // Depth is assigned in parent order below. Each layout then places the nodes before fitting.
  const nodes = sizes.map(
    (item) =>
      ({
        ...item,
        kind: records[item.id].kind,
        parent: records[item.id].parent,
        children: [] as LayoutNode[],
        route: [] as number[],
      }) as LayoutNode,
  );
  const byId = new Map<string | undefined, LayoutNode>(
    nodes.map((n) => [n.id, n]),
  );
  for (const node of nodes) {
    const parent = byId.get(records[node.id].parent);
    parent?.children.push(node);
  }
  const root = nodes.find((n) => !records[n.id].parent)!;
  const verdict = root?.children.findLast(
    (n) => n.kind === "Verdict" && !records[n.id].inactive,
  );
  const order: LayoutNode[] = [];
  function visit(n: LayoutNode) {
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
