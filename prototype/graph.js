import {
  forceSimulation,
  forceX,
  forceY,
  forceLink,
  forceCollide,
} from "d3-force";
import { records } from "./session.js";

export function graph(map, onSelect) {
  const svg = map.querySelector("svg");
  const points = Object.entries(records).map(([id, r], j) => {
    const el = document.createElement("button");
    el.className = "point";
    el.id = "node-" + id;
    el.dataset.kind = j;
    el.innerHTML =
      "<strong>0" + (j + 1) + "</strong><small>" + r.label + "</small>";
    map.append(el);
    const p = { id, x: r.x, y: r.y, tx: r.x, ty: r.y, el };
    el.onclick = () => onSelect(id);
    el.onpointerdown = (e) => {
      el.setPointerCapture(e.pointerId);
      sim.alphaTarget(0.35).restart();
    };
    el.onpointermove = (e) => {
      if (!el.hasPointerCapture(e.pointerId)) return;
      const r = map.getBoundingClientRect();
      p.fx = Math.min(
        425,
        Math.max(75, ((e.clientX - r.left) / r.width) * 500),
      );
      p.fy = Math.min(
        282,
        Math.max(40, ((e.clientY - r.top) / r.height) * 340),
      );
    };
    el.onlostpointercapture = () => {
      p.tx = p.fx ?? p.tx;
      p.ty = p.fy ?? p.ty;
      p.fx = p.fy = null;
      sim.force("x").x((d) => d.tx);
      sim.force("y").y((d) => d.ty);
      sim.alphaTarget(0);
    };
    return p;
  });
  const links = points
    .filter((p) => records[p.id].parent)
    .map((p) => {
      const el = document.createElementNS(svg.namespaceURI, "path");
      el.setAttribute("class", "edge");
      if (p.id === "archive") el.setAttribute("stroke-dasharray", "6 5");
      svg.append(el);
      return { source: records[p.id].parent, target: p.id, el };
    });
  function draw() {
    for (const p of points) {
      p.el.style.left = p.x / 5 + "%";
      p.el.style.top = p.y / 3.4 + "%";
    }
    for (const { source: s, target: t, el } of links)
      el.setAttribute("d", "M" + s.x + " " + s.y + "L" + t.x + " " + t.y);
  }
  const sim = forceSimulation(points)
    .force("x", forceX((p) => p.tx).strength(0.55))
    .force("y", forceY((p) => p.ty).strength(0.55))
    .force(
      "link",
      forceLink(links)
        .id((p) => p.id)
        .distance(155)
        .strength(0.1),
    )
    .force("collide", forceCollide(52))
    .on("tick", draw);
  sim.stop().tick(100);
  draw();
  return (active, visible, trail, animate) => {
    for (const p of points) {
      p.el.hidden = !visible.includes(p.id);
      p.el.setAttribute("aria-pressed", p.id === active);
      p.el.classList.toggle("traced", trail.includes(p.id));
      if (animate && p.id === active)
        p.el
          .querySelector("strong")
          .animate(
            [
              { scale: 0.65, opacity: 0 },
              { scale: 1.12, offset: 0.6 },
              { scale: 1 },
            ],
            { duration: 420 },
          );
    }
    for (const { source, target, el } of links) {
      el.style.visibility = target.el.hidden ? "hidden" : "visible";
      const lit = trail.includes(source.id) && trail.includes(target.id);
      el.classList.toggle("lit", lit);
      el.getAnimations().forEach((a) => a.cancel());
      if (!animate || target.id !== active) continue;
      if (lit) {
        const length = el.getTotalLength();
        el.animate(
          [
            { strokeDasharray: length, strokeDashoffset: length },
            { strokeDasharray: length, strokeDashoffset: 0 },
          ],
          { duration: 600, easing: "ease-out" },
        );
      }
      const dx = target.x - source.x,
        dy = target.y - source.y,
        len = Math.hypot(dx, dy) || 1;
      source.vx -= (dx / len) * 9;
      source.vy -= (dy / len) * 9;
      target.vx += (dx / len) * 5;
      target.vy += (dy / len) * 5;
      sim.alpha(0.55).restart();
    }
  };
}
