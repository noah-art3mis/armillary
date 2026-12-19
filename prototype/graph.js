import { forceSimulation, forceX, forceY, forceCollide } from "d3-force";
import { records } from "./session.js";

// Anchor positions for the two branches of the fictional airport case.
const layouts = {
  Pyramid: {
    post: [50, 13],
    claim: [33, 38],
    search: [33, 62],
    bulletin: [17, 87],
    archive: [49, 87],
    article: [82, 38],
    message: [82, 62],
  },
  Radial: {
    post: [50, 50],
    claim: [35, 37],
    search: [20, 50],
    bulletin: [11, 23],
    archive: [11, 77],
    article: [67, 37],
    message: [86, 50],
  },
  Constellation: {
    post: [50, 50],
    claim: [32, 64],
    search: [18, 39],
    bulletin: [35, 17],
    archive: [64, 15],
    article: [76, 62],
    message: [56, 84],
  },
};
const glyphs = {
  Source: "✦",
  Claim: "“",
  Question: "?",
  Evidence: "≡",
  Document: "¶",
};

export function graph(map, onSelect) {
  const svg = map.querySelector("svg");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const points = Object.entries(records).map(([id, item]) => {
    const el = document.createElement("button");
    el.className = "point";
    el.id = "node-" + id;
    el.dataset.kind = item.kind;
    const heading =
      item.kind === item.label ? item.kind : item.kind + " · " + item.label;
    el.innerHTML = `<span class="glyph" aria-hidden="true">${glyphs[item.kind]}</span>
      <span class="metadata">${item.kind}</span><span class="summary">${item.summary ?? item.detail}</span>
      <small>${item.label}</small><time>${item.time} UTC</time>`;
    el.setAttribute(
      "aria-label",
      heading + ". " + (item.summary ?? item.detail),
    );
    map.append(el);
    const p = { id, el };
    let dragged = false;
    el.onclick = (event) => {
      if (!dragged || event.detail === 0) onSelect(id);
    };
    el.onpointerdown = (event) => {
      dragged = false;
      if (map.dataset.view !== "Pyramid") return;
      el.setPointerCapture(event.pointerId);
    };
    el.onpointermove = (event) => {
      if (!el.hasPointerCapture(event.pointerId)) return;
      dragged = true;
      const r = map.getBoundingClientRect();
      const x = el.offsetWidth / 2,
        y = el.offsetHeight / 2;
      p.fx = Math.min(r.width - x, Math.max(x, event.clientX - r.left));
      p.fy = Math.min(r.height - y, Math.max(y, event.clientY - r.top));
      sim.alphaTarget(0.35).restart();
    };
    el.onlostpointercapture = () => {
      p.fx = p.fy = null;
      if (motion.matches) layout(map.dataset.view);
      else sim.alphaTarget(0);
    };
    return p;
  });
  const links = points
    .filter((p) => records[p.id].parent)
    .map((p) => {
      const item = records[p.id];
      const el = document.createElementNS(svg.namespaceURI, "path");
      el.setAttribute("class", "edge");
      if (p.id === "archive") el.setAttribute("stroke-dasharray", "6 5");
      const caption = document.createElementNS(svg.namespaceURI, "text");
      caption.textContent = item.edge;
      svg.append(el, caption);
      return {
        source: points.find((parent) => parent.id === item.parent),
        target: p,
        el,
        caption,
      };
    });
  function draw() {
    for (const p of points) {
      p.el.style.left = p.x + "px";
      p.el.style.top = p.y + "px";
    }
    for (const { source: s, target: t, el, caption } of links) {
      const y = (s.y + t.y) / 2;
      const path =
        map.dataset.view === "Pyramid"
          ? `M${s.x} ${s.y} C${s.x} ${y},${t.x} ${y},${t.x} ${t.y}`
          : `M${s.x} ${s.y} L${t.x} ${t.y}`;
      el.setAttribute("d", path);
      caption.setAttribute("x", (s.x + t.x) / 2);
      caption.setAttribute("y", y);
    }
  }
  const sim = forceSimulation(points)
    .stop()
    .velocityDecay(0.75)
    .force("collide", forceCollide(32))
    .on("tick", draw);
  const controls = document.querySelectorAll("[data-layout]");
  function layout(view) {
    map.dataset.view = view;
    for (const p of points) {
      const [x, y] = layouts[view][p.id];
      p.el.dataset.side = x > 50 ? "left" : "right";
      p.el.dataset.below = y < 50;
    }
    for (const button of controls)
      button.setAttribute("aria-pressed", button.dataset.layout === view);
    const anchors = layouts[view];
    const width = map.clientWidth,
      height = map.clientHeight;
    sim
      .force("x", forceX((p) => (anchors[p.id][0] * width) / 100).strength(0.5))
      .force(
        "y",
        forceY((p) => (anchors[p.id][1] * height) / 100).strength(0.5),
      );
    sim.stop().alphaTarget(0);
    for (const p of points) {
      p.x = (anchors[p.id][0] * width) / 100;
      p.y = (anchors[p.id][1] * height) / 100;
      p.vx = p.vy = 0;
    }
    draw();
  }
  for (const button of controls)
    button.onclick = () => layout(button.dataset.layout);
  layout("Pyramid");
  new ResizeObserver(() => layout(map.dataset.view)).observe(map);
  motion.addEventListener("change", () => layout(map.dataset.view));
  return (active, visible, trail, animate) => {
    for (const p of points) {
      p.el.hidden = !visible.includes(p.id);
      p.el.setAttribute("aria-pressed", p.id === active);
      if (animate && p.id === active && !motion.matches)
        p.el.animate(
          { opacity: [0, 1] },
          { duration: 160, easing: "ease-out" },
        );
    }
    for (const { source, target, el, caption } of links) {
      el.style.visibility = caption.style.visibility =
        target.el.hidden || source.el.hidden ? "hidden" : "visible";
      const lit = trail.includes(source.id) && trail.includes(target.id);
      el.classList.toggle("lit", lit);
    }
  };
}
