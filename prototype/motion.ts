import type { GraphPoint } from "./graph.ts";
import type { LayoutNode } from "./layout/types.ts";
import type { pan } from "./viewport.ts";
import { easeBackOut } from "d3-ease";

type Snapshot = ReturnType<typeof snapshot>;

// Keep geometry in screen coordinates across zoom changes and interrupted transitions.
export function snapshot(
  points: GraphPoint[],
  viewport: ReturnType<typeof pan>,
) {
  const { x, y, scale } = viewport.transform();
  return new Map(
    points
      .filter((p) => p.route)
      .map((p) => [
        p.id,
        {
          box: p.el.getBoundingClientRect(),
          edge: p.edge,
          x: x + p.x * scale,
          y: y + p.y * scale,
          route: p.route.map((v, i) => v * scale + (i % 2 ? y : x)),
          width: p.width * scale,
          height: p.height * scale,
        },
      ]),
  );
}

// Pad the shorter polyline with repeated endpoints, preserving every bend at rest.
function tween(node: LayoutNode, source: Snapshot, scale: number) {
  const from = source.get(node.id);
  // New nodes grow at their destination. Only size may overshoot.
  if (!from)
    return (point: GraphPoint, t: number, pop: number) => {
      point.x = node.x;
      point.y = node.y;
      point.route = node.route;
      point.width = node.width * pop;
      point.height = node.height * pop;
      point.el.style.transform = "translate(-50%, -50%) scale(" + pop + ")";
    };
  const first = from.edge?.parent === node.parent ? from.route : [];
  // Labels enlarge the collision box, not the button being animated.
  const sx = from.box.width / (scale * node.boxWidth!);
  const sy = from.box.height / (scale * node.boxHeight!);
  const count = Math.max(first.length, node.route.length);
  return (point: GraphPoint, t: number) => {
    const mix = (a: number, b: number) => (a / scale) * (1 - t) + b * t;
    point.x = mix(from.x, node.x);
    point.y = mix(from.y, node.y);
    point.width = mix(from.width, node.width);
    point.height = mix(from.height, node.height);
    point.route = Array.from({ length: count }, (_, i) =>
      mix(
        first[i] ?? (i % 2 ? from.y : from.x),
        node.route[i] ?? (i % 2 ? node.y : node.x),
      ),
    );
    point.el.style.transform =
      "translate(-50%, -50%) scale(" +
      (sx * (1 - t) + t) +
      "," +
      (sy * (1 - t) + t) +
      ")";
  };
}

export function transitions(
  map: HTMLElement,
  points: GraphPoint[],
  draw: () => void,
) {
  let frame: number;
  let leaving: ((t: number) => void)[] = [],
    entering: SVGPathElement[] = [];
  function fadeEdges(source: Snapshot, scale: number) {
    const current = new Map(points.map((p) => [p.id, p]));
    const svg = map.querySelector("svg")!;
    for (const [id, old] of source) {
      const edge = old.edge;
      if (!edge || current.get(id)?.edge?.parent === edge.parent) continue;
      const parent = source.get(edge.parent);
      if (!parent) continue;
      const path = edge.el.cloneNode(false) as SVGPathElement;
      path.removeAttribute("data-target");
      path.setAttribute("aria-hidden", "true");
      path.dataset.leaving = "";
      path.style.removeProperty("stroke");
      svg.prepend(path);
      const a = current.get(edge.parent),
        b = current.get(id);
      const route = old.route.map((v) => v / scale);
      leaving.push((t) => {
        path.style.opacity = String(1 - t);
        path.setAttribute(
          "d",
          [
            "M",
            a?.x ?? parent.x / scale,
            a?.y ?? parent.y / scale,
            "L",
            ...route,
            b?.x ?? old.x / scale,
            b?.y ?? old.y / scale,
          ].join(" "),
        );
      });
    }
    entering = points
      .filter((p) => p.edge && p.edge.parent !== source.get(p.id)?.edge?.parent)
      .map((p) => p.edge!.el);
  }
  function cancel() {
    cancelAnimationFrame(frame);
    for (const el of entering) el.style.removeProperty("opacity");
    if (leaving.length)
      map.querySelectorAll("[data-leaving]").forEach((el) => el.remove());
    leaving = [];
    entering = [];
    map.removeAttribute("data-moving");
  }
  function start(source: Snapshot | null, nodes: LayoutNode[], scale: number) {
    cancel();
    const finish = () => {
      cancel();
      nodes.forEach(({ x, y, route, otherRoutes, width, height }, i) => {
        Object.assign(points[i], { x, y, route, otherRoutes, width, height });
        points[i].el.style.removeProperty("transform");
      });
      draw();
    };
    if (!source?.size) return finish();
    fadeEdges(source, scale);
    const moves = nodes.map((n) => tween(n, source, scale));
    const began = performance.now();
    function tick(now: number) {
      const elapsed = Math.max(0, now - began) / 360;
      if (elapsed >= 1) return finish();
      const t = layoutEase(elapsed);
      const pop = easeBackOut(elapsed);
      moves.forEach((move, i) => move(points[i], t, pop));
      for (const fade of leaving) fade(t);
      for (const el of entering) el.style.opacity = String(t);
      draw();
      frame = requestAnimationFrame(tick);
    }
    map.setAttribute("data-moving", "");
    tick(began);
  }
  return { start, cancel };
}

// Zero velocity and acceleration at both endpoints keep arrivals gentle.
export function layoutEase(t: number) {
  return t * t * t * (10 + t * (6 * t - 15));
}
