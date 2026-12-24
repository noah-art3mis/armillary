import { crosses, distanceToSegment } from "./layout/geometry.ts";
import type { LayoutNode, LayoutCards, Anchors } from "./layout/types.ts";
import { test } from "vitest";
import assert from "node:assert/strict";
import { records } from "./session.ts";
import { arrange, createLayout } from "./layout/index.ts";
test("stream updates reuse unchanged geometry but not a new parent, size or drag", () => {
  const layout = createLayout();
  const graph = {
    claim: { kind: "Main claim" },
    question: { kind: "Item", parent: "claim" },
    source: { label: "", kind: "Item", parent: "question" },
  };
  const sizes = Object.keys(graph).map((id) => ({ id, width: 80, height: 60 }));
  const moves = new Map();
  const draw = () => layout(graph, "Radial", sizes, 900, 600, moves);
  const first = draw();
  graph.source.label = "Updated";
  assert.equal(draw(), first);
  graph.source.parent = "claim";
  const fork = draw();
  assert.equal(fork.nodes[2].parent, "claim");
  sizes[2].width = 110;
  const wider = draw();
  assert.equal(wider.nodes[2].width, 110);
  moves.set("source", { x: 238, y: -180 });
  const [root, , source] = draw().nodes;
  assert.equal(Math.round(source.x - root.x), 238);
});
test("a source edge avoids the intervening claim in free layouts", () => {
  const graph: LayoutCards = {
    claim: { kind: "Main claim" },
    q: { kind: "Item", parent: "claim" },
    a: { kind: "Item", parent: "q" },
    b: { kind: "Item", parent: "q" },
    c: { kind: "Item", parent: "q" },
  };
  const sizes = Object.keys(graph).map((id) => ({ id, width: 80, height: 40 }));
  for (const view of ["Radial", "Constellation"])
    for (const moves of [
      new Map(),
      new Map([["q", { x: 113, y: 0 }]]),
      new Map([
        ["q", { x: 113, y: 0 }],
        ["b", { x: -200, y: 0 }],
      ]),
    ]) {
      const {
        nodes: [root, q, , b],
      } = arrange(graph, view, sizes, 800, 600, moves);
      let x = q.x,
        y = q.y;
      const path = [...b.route, b.x, b.y];
      for (let i = 0; i < path.length; i += 2) {
        const dx = path[i] - x,
          dy = path[i + 1] - y;
        const t = Math.max(
          0,
          Math.min(
            1,
            ((root.x - x) * dx + (root.y - y) * dy) / (dx * dx + dy * dy),
          ),
        );
        assert.ok(
          Math.hypot(x + t * dx - root.x, y + t * dy - root.y) >
            Math.hypot(40, 20),
        );
        x = path[i];
        y = path[i + 1];
      }
    }
});

function crossings(nodes: LayoutNode[]) {
  const index = new Map(nodes.map((n) => [n.id, n]));
  const segments: [number[], number[], string][] = [],
    hits = [];
  const side = ([x, y]: number[], [a, b]: number[], [i, j]: number[]) =>
    (a - x) * (j - y) - (b - y) * (i - x);
  for (const n of nodes) {
    const parent = index.get(n.parent ?? "");
    if (!parent) continue;
    let a = [parent.x, parent.y];
    const path = [...n.route, n.x, n.y];
    for (let i = 0; i < path.length; i += 2) {
      const b = path.slice(i, i + 2);
      for (const [c, d, id] of segments) {
        if (
          side(a, b, c) * side(a, b, d) < 0 &&
          side(c, d, a) * side(c, d, b) < 0
        )
          hits.push([id, n.id]);
      }
      segments.push([a, b, n.id]);
      a = b;
    }
  }
  return hits;
}

test("evidence paths stay separate before and after moving the question in both examples", () => {
  const graph: LayoutCards = {
    claim: { kind: "Main claim" },
    question: { kind: "Item", parent: "claim" },
    departures: { kind: "Item", parent: "question" },
    notice: { kind: "Item", parent: "question" },
    passage: { kind: "Item", parent: "departures" },
    finding: { kind: "Item", parent: "passage" },
    report: { kind: "Item", parent: "finding" },
  };

  for (const view of ["Radial", "Constellation"])
    for (const [w, h] of [
      [390, 630],
      [1440, 900],
    ]) {
      for (const example of [graph, records])
        for (const moves of [
          new Map(),
          new Map([["question", { x: 238, y: -25 }]]),
        ]) {
          const measured = Object.keys(example).map((id) => ({
            id,
            width: 85,
            height: 80,
          }));
          const { nodes } = arrange(example, view, measured, w, h, moves);
          assert.deepEqual(crossings(nodes), [], view + " " + w);
        }
    }
});

function positions(
  graph: LayoutCards,
  view: string,
  width: number,
  height: number,
): { anchors: Anchors } {
  const { nodes } = arrange(
    graph,
    view,
    Object.keys(graph).map((id) => ({ id, width: 100, height: 80 })),
    width,
    height,
  );
  const center = nodes.find((n) => n.id === "main");
  assert.ok(center);
  return {
    anchors: Object.fromEntries(
      nodes.map((n) => [n.id, [n.x - center.x, n.y - center.y]]),
    ),
  };
}

test("streamed discoveries keep previous node coordinates relative to the claim", () => {
  for (const view of ["Radial", "Constellation", "Pyramid"]) {
    const layout = createLayout();
    const graph: LayoutCards = {
      main: { kind: "Main claim" },
      q: { kind: "Item", parent: "main" },
      a: { kind: "Item", parent: "q" },
      b: { kind: "Item", parent: "q" },
    };
    const draw = () =>
      layout(
        graph,
        view,
        Object.keys(graph).map((id) => ({ id, width: 85, height: 80 })),
        390,
        630,
      );
    const before = draw();
    for (const [id, parent] of [
      ["early", "a"],
      ["other", "q"],
      ["fork", "main"],
      ["tail", "other"],
    ]) {
      graph[id] = { kind: "Item", parent };
      const after = draw();
      for (const [i, node] of before.nodes.entries())
        for (const key of ["x", "y"] as const)
          assert.ok(
            Math.abs(
              node[key] -
                before.nodes[0][key] -
                (after.nodes[i][key] - after.nodes[0][key]),
            ) < 1e-7,
            view + " moved " + node.id,
          );
    }
  }
});
test("sibling evidence runs down one source column with separate incoming and outgoing routes", () => {
  const graph: LayoutCards = {
    s: { kind: "Source" },
    a: { parent: "s", kind: "Evidence" },
    b: { parent: "s", kind: "Evidence" },
    f: { parent: "a", kind: "Finding" },
  };
  const {
    nodes: [s, a, b, f],
  } = arrange(
    graph,
    "Pyramid",
    Object.keys(graph).map((id) => ({ id, width: 88, height: 60 })),
    800,
    600,
  );
  assert.equal(a.x, b.x);
  assert.ok(b.y > a.y + a.height);
  assert.ok(f.y > b.y + b.height);
  assert.equal(b.parent, s.id);
  assert.ok(b.route.some((x, i) => i % 2 === 0 && x < a.x - a.width / 2));
  assert.ok(f.route.some((x, i) => i % 2 === 0 && x > b.x + b.width / 2));
});
test("adjacent Pyramid passage stacks leave room for both connector lines", () => {
  const graph: LayoutCards = {
    root: { kind: "Main claim" },
    left: { parent: "root", kind: "Source" },
    right: { parent: "root", kind: "Source" },
    a: { parent: "left", kind: "Evidence" },
    b: { parent: "left", kind: "Evidence" },
    c: { parent: "right", kind: "Evidence" },
    d: { parent: "right", kind: "Evidence" },
    finding: { parent: "a", kind: "Finding" },
  };
  const {
    nodes: [, left, , a, b, c, , finding],
  } = arrange(
    graph,
    "Pyramid",
    Object.keys(graph).map((id) => ({ id, width: 88, height: 60 })),
    800,
    600,
  );
  const outgoing = finding.route[0];
  const incoming = c.route.at(-2);
  assert.ok(incoming !== undefined);
  assert.ok(outgoing - (a.x + a.width / 2) >= 12);
  assert.ok(incoming - outgoing >= 12);
  assert.ok(c.x - c.width / 2 - incoming >= 12);
  assert.ok(a.y - left.y - left.height >= 36);
  assert.ok(b.y - a.y - a.height >= 28);
});
test("Pyramid card widths stay inside their leaf lanes", () => {
  const trail = {
    ...records,
    third: { kind: "Item", parent: "main" },
    other: { kind: "Item", parent: "third" },
  };
  const { anchors } = positions(trail, "Pyramid", 1400, 600);
  assert.ok(anchors.police[0] - anchors.city[0] > 100);
});
test("All layouts accept longer discovery trails without fixture coordinates", () => {
  const trail: LayoutCards = { ...records };
  let parent = "video";
  for (const id of [
    "search1",
    "passage1",
    "search2",
    "passage2",
    "search3",
    "passage3",
  ]) {
    trail[id] = {
      kind: id.startsWith("search") ? "Search" : "Evidence",
      parent,
    };
    parent = id;
  }
  for (const view of ["Constellation", "Radial", "Pyramid"]) {
    const { anchors } = positions(trail, view, 390, 630);
    assert.deepEqual(Object.keys(anchors).sort(), Object.keys(trail).sort());
    assert.equal(
      new Set(Object.values(anchors).map(String)).size,
      Object.keys(trail).length,
    );
    for (const pt of Object.values(anchors))
      assert.ok(pt.every(Number.isFinite));
  }
});
test("siblings and a third lead have separate positions even when the middle branch forks", () => {
  for (const graph of [
    records,
    {
      ...records,
      third: { kind: "Item", parent: "main" },
      other: { kind: "Item", parent: "third" },
    },
  ]) {
    for (const view of ["Constellation", "Radial", "Pyramid"]) {
      const { anchors } = positions(graph, view, 390, 630);
      assert.equal(
        new Set(Object.values(anchors).map(String)).size,
        Object.keys(graph).length,
        view,
      );
    }
  }
});

test("Constellation routes crowded branches around other sources and passages", () => {
  const graph: LayoutCards = {
    claim: { kind: "Main claim" },
    question: { kind: "Question", parent: "claim" },
  };
  for (let i = 0; i < 8; i++) {
    const parent = "source" + i;
    graph[parent] = { kind: "Source", parent: "question" };
    graph["departure" + i] = { kind: "Evidence", parent };
    graph["arrival" + i] = { kind: "Evidence", parent };
  }
  const sizes = Object.entries(graph).map(([id, { kind }]) => {
    const [width, height] = {
      "Main claim": [58, 108],
      Question: [64, 98],
      Source: [72, 122],
      Evidence: [56, 98],
    }[kind]!;
    return { id, width, height };
  });
  for (const [width, height] of [
    [1440, 700],
    [390, 600],
  ]) {
    const { nodes } = arrange(graph, "Constellation", sizes, width, height);
    const index = new Map(nodes.map((n) => [n.id, n]));
    for (const n of nodes.slice(1)) {
      const parent = index.get(n.parent ?? "");
      assert.ok(parent);
      let a: { x: number; y: number } = parent;
      const path = [...n.route, n.x, n.y];
      for (let i = 0; i < path.length; i += 2) {
        const dx = path[i] - a.x,
          dy = path[i + 1] - a.y;
        for (const p of nodes) {
          if (p === parent || p === n) continue;
          const t = Math.max(
            0,
            Math.min(
              1,
              ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy),
            ),
          );
          assert.ok(
            Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy) >=
              Math.min(p.width, p.height) / 2,
            n.id + " cuts through " + p.id,
          );
        }
        a = { x: path[i], y: path[i + 1] };
      }
    }
    assert.deepEqual(crossings(nodes), []);
  }
});
test("a full investigation keeps every measured label and route in bounds", () => {
  const graph: LayoutCards = { claim: { kind: "Main claim" } };
  for (let i = 1; i <= 46; i++)
    graph[i] = { kind: "Item", parent: i <= 16 ? "claim" : String(i - 16) };
  const sizes = Object.keys(graph).map((id, i) => ({
    id,
    width: 90 + i,
    height: 80,
  }));
  for (const view of ["Pyramid", "Radial", "Constellation"]) {
    const { nodes, scale } = arrange(graph, view, sizes, 390, 610);
    assert.equal(nodes.length, 47);
    for (const a of nodes) {
      assert.ok(a.x >= a.width / 2 && a.y >= a.height / 2);
      assert.ok(
        (a.x + a.width / 2) * scale <= 390 &&
          (a.y + a.height / 2) * scale <= 610,
      );
      for (const b of nodes)
        if (a !== b)
          assert.ok(
            Math.abs(a.x - b.x) >= (a.width + b.width) / 2 ||
              Math.abs(a.y - b.y) >= (a.height + b.height) / 2,
          );
    }
  }
});
test("a single pivot with a wide fork keeps every spoke clear of its source", () => {
  const graph: LayoutCards = {
    source: { kind: "Main claim" },
    pivot: { kind: "Item", parent: "source" },
  };
  for (let i = 0; i < 12; i++)
    graph["leaf" + i] = { kind: "Item", parent: "pivot" };
  for (const view of ["Radial", "Constellation"]) {
    const {
      nodes: [source, pivot, ...leaves],
    } = arrange(
      graph,
      view,
      Object.keys(graph).map((id) => ({ id, width: 130, height: 80 })),
      1000,
      700,
    );
    for (const leaf of leaves) {
      const t = (source.y - pivot.y) / (leaf.y - pivot.y);
      if (t > 0 && t < 1)
        assert.ok(
          Math.abs(pivot.x + t * (leaf.x - pivot.x) - source.x) > 65,
          view,
        );
    }
  }
});
test("Pyramid keeps a returned thread in its own column across a switch", () => {
  const records = {
    claim: { kind: "Main claim" },
    a: { kind: "Item", parent: "claim", thread: "alpha" },
    b: { kind: "Item", parent: "claim", thread: "beta" },
    a1: { kind: "Item", parent: "a", thread: "alpha" },
    b1: { kind: "Item", parent: "b", thread: "beta" },
    a2: { kind: "Item", parent: "a", thread: "alpha" },
  };
  const sizes = Object.keys(records).map((id) => ({
    id,
    width: 140,
    height: 90,
  }));
  const {
    nodes: [root, a, b, a1, b1, a2],
  } = arrange(records, "Pyramid", sizes, 1200, 800);
  assert.equal(a.x, a1.x);
  assert.equal(a.x, a2.x);
  assert.notEqual(a.x, b.x);
  assert.ok(root.y < a.y && a.y < a1.y && a1.y < a2.y && b.y < b1.y);
});

test("Pyramid keeps a growing fork separate from the adjacent branch", () => {
  const graph: LayoutCards = {
    claim: { kind: "Main claim" },
    A: { kind: "Item", parent: "claim" },
    B: { kind: "Item", parent: "claim" },
  };
  const draw = () =>
    arrange(
      graph,
      "Pyramid",
      Object.keys(graph).map((id) => ({ id, width: 200, height: 80 })),
      1440,
      900,
    ).nodes;
  let before = draw();
  for (const [id, parent] of [
    ["A1", "A"],
    ["A2", "A"],
    ["A3", "A"],
    ["B1", "B"],
  ]) {
    graph[id] = { kind: "Item", parent };
    const after = draw();
    for (const [i, node] of before.entries()) {
      assert.equal(after[i].x - after[0].x, node.x - before[0].x);
      assert.equal(after[i].y - after[0].y, node.y - before[0].y);
    }
    before = after;
  }
  const [, a, b, a1, a2, a3, b1] = before;
  assert.ok(
    Math.max(a.x, a1.x, a2.x, a3.x) < Math.min(b.x, b1.x),
    "A's connectors must end before B's branch",
  );
  assert.deepEqual(crossings(before), []);
});

test("Pyramid separates connector heights for a crowded middle fork", () => {
  const graph: LayoutCards = {
    claim: { kind: "Main claim" },
    a: { kind: "Item", parent: "claim" },
    b: { kind: "Item", parent: "claim" },
    c: { kind: "Item", parent: "claim" },
    b1: { kind: "Item", parent: "b" },
    b2: { kind: "Item", parent: "b" },
    b3: { kind: "Item", parent: "b" },
    c1: { kind: "Item", parent: "c" },
    a1: { kind: "Item", parent: "a" },
  };
  const { nodes } = arrange(
    graph,
    "Pyramid",
    Object.keys(graph).map((id) => ({ id, width: 200, height: 80 })),
    1440,
    900,
  );
  for (const a of nodes.slice(4))
    for (const b of nodes.slice(4)) {
      if (a.parent === b.parent) continue;
      const [x, y, x2] = a.route,
        [u, v, u2] = b.route;
      assert.ok(
        y !== v ||
          Math.max(x, x2) < Math.min(u, u2) ||
          Math.max(u, u2) < Math.min(x, x2),
      );
    }
});

test("the verdict sits directly above the claim and the constellation centers on the claim", () => {
  const graph: LayoutCards = {
    claim: { kind: "Main claim" },
    q: { kind: "Question", parent: "claim" },
    src: { kind: "Source", parent: "q" },
    v: { kind: "Verdict", parent: "claim" },
  };
  const sizes = Object.keys(graph).map((id) => ({
    id,
    width: 130,
    height: 72,
  }));
  for (const view of ["Pyramid", "Constellation"]) {
    const {
      nodes: [claim, q, src, v],
      scale,
    } = arrange(graph, view, sizes, 390, 620);
    assert.ok(v.y + v.height / 2 < claim.y - claim.height / 2, view);
    assert.equal(Math.round(v.x), Math.round(claim.x));
    assert.equal(v.parent, "claim");
    if (view === "Constellation") {
      assert.equal(Math.round(claim.x * scale), 195);
      assert.equal(Math.round(claim.y * scale), 310);
    } else assert.ok(q.y > claim.y && src.y > q.y);
  }
});
test("Pyramid routes expanded verdict branches clear of the claim and investigation", () => {
  const graph: LayoutCards = {
    claim: { kind: "Main claim" },
    q: { kind: "Item", parent: "claim" },
    v: { kind: "Verdict", parent: "claim" },
    instruction: { kind: "Item", parent: "v" },
    next: { kind: "Item", parent: "instruction" },
  };
  const sizes = Object.keys(graph).map((id) => ({
    id,
    width: 150,
    height: 80,
  }));
  const {
    nodes: [claim, q, v, instruction, next],
  } = arrange(graph, "Pyramid", sizes, 900, 800);
  assert.ok(
    next.y < instruction.y &&
      instruction.y < v.y &&
      v.y < claim.y &&
      claim.y < q.y,
  );
  for (const n of [instruction, next])
    for (let i = 1; i < n.route.length; i += 2)
      assert.ok(n.route[i] < claim.y - claim.height / 2);
});

test("Pyramid stacks findings from the same evidence column and preserves each assertion connector", () => {
  const cards: LayoutCards = {
    s: { kind: "Source" },
    a: { kind: "Evidence", parent: "s" },
    b: { kind: "Evidence", parent: "s" },
    f: { kind: "Finding", parent: "a" },
    g: { kind: "Finding", parent: "b" },
    h: { kind: "Finding", parent: "a" },
  };
  const {
    nodes: [, , b, f, g, h],
  } = arrange(
    cards,
    "Pyramid",
    Object.keys(cards).map((id) => ({ id, width: 90, height: 60 })),
    800,
    600,
  );
  assert.equal(g.x, f.x);
  assert.equal(h.x, f.x);
  assert.ok(f.y + f.height < g.y && g.y + g.height < h.y);
  assert.equal(g.route[1], b.y);
});

test("Evidence aligns branches even when observations arrive in a different order", () => {
  const graph: LayoutCards = { root: { kind: "Verdict", tier: 0 } };
  for (const id of ["a", "b", "c", "d"])
    graph[id] = { kind: "Finding", parent: "root", tier: 1 };
  for (const id of ["b", "d", "a", "c"])
    graph[id + "-obs"] = { kind: "Evidence", parent: id, tier: 3 };
  const sizes = Object.keys(graph).map((id) => ({ id, width: 80, height: 90 }));
  const { nodes } = arrange(graph, "Constellation", sizes, 900, 600);
  const [root, ...rest] = nodes;
  for (const n of rest.slice(4)) {
    const parent = nodes.find((p) => p.id === n.parent)!;
    assert.ok(
      Math.hypot(n.x - parent.x, n.y - parent.y) <
        Math.hypot(n.x - root.x, n.y - root.y),
    );
  }
});

test("a shared citation reorders the Evidence rings to keep both branches clear", () => {
  const graph: LayoutCards = { root: { kind: "Verdict", tier: 0 } };
  for (const id of ["a", "b", "c", "d"]) {
    graph[id] = { kind: "Finding", parent: "root", tier: 1 };
    graph[id + id] = { kind: "Evidence", parent: id, tier: 2 };
  }
  const sizes = Object.keys(graph).map((id) => ({ id, width: 80, height: 90 }));
  const layout = createLayout();
  const render = () => layout(graph, "Constellation", sizes, 900, 600).nodes;
  const initial = render();
  graph.aa.otherParents = ["c"];
  const updated = render();
  assert.notEqual(initial, updated);
  const byId = new Map(updated.map((n) => [n.id, n]));
  const links = updated.flatMap((n) =>
    [n.parent, ...(graph[n.id].otherParents ?? [])]
      .filter(Boolean)
      .map((id) => [byId.get(id!)!, n] as const),
  );
  for (const [a, b] of links)
    for (const [c, d] of links) assert.ok(!crosses(a, b, c, d));
});

test("a finding citing another finding does not draw a false link through the verdict", () => {
  const graph = {
    r: { kind: "Verdict", tier: 0 },
    f: { kind: "Finding", tier: 1, parent: "r" },
    g: { kind: "Finding", tier: 1, parent: "f" },
  };
  const sizes = Object.keys(graph).map((id) => ({ id, width: 80, height: 90 }));
  const {
    nodes: [r, f, g],
  } = arrange(graph, "Constellation", sizes, 900, 600);
  let from = { x: f.x, y: f.y };
  const path = [...g.route, g.x, g.y];
  for (let i = 0; i < path.length; i += 2) {
    const to = { x: path[i], y: path[i + 1] };
    assert.ok(distanceToSegment(r, from, to) >= r.width / 2);
    from = to;
  }
});

test("new findings clear an existing pin as evidence arrives", () => {
  const graph: LayoutCards = {
    r: { kind: "Verdict", tier: 0 },
    f: { kind: "Finding", tier: 1, parent: "r" },
    g: { kind: "Finding", tier: 1, parent: "r" },
  };
  const sizes = Object.keys(graph).map((id) => ({ id, width: 80, height: 90 }));
  const {
    nodes: [r, f, g],
  } = arrange(
    graph,
    "Constellation",
    sizes,
    900,
    600,
    new Map([["f", { x: -132, y: 0 }]]),
  );
  assert.equal(f.x - r.x, -132);
  assert.ok(Math.abs(f.x - g.x) >= 80 || Math.abs(f.y - g.y) >= 90);
});

test("a shared evidence link also bends around the verdict when its endpoints are pinned", () => {
  const graph = {
    r: { kind: "Verdict", tier: 0 },
    f: { kind: "Finding", tier: 1, parent: "r" },
    g: { kind: "Finding", tier: 1, parent: "r" },
    a: { kind: "Evidence", tier: 2, parent: "g", otherParents: ["f"] },
  };
  const sizes = Object.keys(graph).map((id) => ({ id, width: 80, height: 90 }));
  const {
    nodes: [, , , a],
  } = arrange(
    graph,
    "Constellation",
    sizes,
    900,
    600,
    new Map([
      ["f", { x: -150, y: 0 }],
      ["a", { x: 250, y: 0 }],
    ]),
  );
  assert.ok(a.otherRoutes?.get("f")?.length);
});
