import { easeBackOut } from "d3-ease";

// Keep geometry in screen coordinates across zoom changes and interrupted transitions.
export function snapshot(points, viewport) {
  const { x, y, scale } = viewport.transform();
  return new Map(
    points
      .filter((p) => p.route)
      .map((p) => [
        p.id,
        {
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
function tween(node, source, scale) {
  const from = source.get(node.id);
  // New nodes grow at their destination. Only size may overshoot.
  if (!from)
    return (point, t, pop) => {
      point.x = node.x;
      point.y = node.y;
      point.route = node.route;
      point.width = node.width * pop;
      point.height = node.height * pop;
      point.el.style.transform = "translate(-50%, -50%) scale(" + pop + ")";
    };
  const first = from.route;
  const count = Math.max(first.length, node.route.length);
  return (point, t) => {
    const mix = (a, b) => (a / scale) * (1 - t) + b * t;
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
      point.width / node.width +
      "," +
      point.height / node.height +
      ")";
  };
}

export function transitions(map, points, draw) {
  let frame;
  function cancel() {
    cancelAnimationFrame(frame);
    map.removeAttribute("data-moving");
  }
  function start(source, nodes, scale) {
    cancel();
    const finish = () => {
      cancel();
      nodes.forEach(({ x, y, route, width, height }, i) => {
        Object.assign(points[i], { x, y, route, width, height });
        points[i].el.style.removeProperty("transform");
      });
      draw();
    };
    if (!source?.size) return finish();
    const moves = nodes.map((n) => tween(n, source, scale));
    const began = performance.now();
    function tick(now) {
      const elapsed = Math.max(0, now - began) / 360;
      if (elapsed >= 1) return finish();
      const t = layoutEase(elapsed);
      const pop = easeBackOut(elapsed);
      moves.forEach((move, i) => move(points[i], t, pop));
      draw();
      frame = requestAnimationFrame(tick);
    }
    map.setAttribute("data-moving", "");
    tick(began);
  }
  return { start, cancel };
}

// Zero velocity and acceleration at both endpoints keep arrivals gentle.
export function layoutEase(t) {
  return t * t * t * (10 + t * (6 * t - 15));
}
