import { forceSimulation, forceX, forceY, forceCollide } from "d3-force";
import { records } from "./session.js";

// Anchor positions for the two branches of the fictional airport case.
const layouts = {
  Pyramid: {
    post: [50, 10],
    main: [50, 30],
    claim: [33, 50],
    reporting: [74, 50],
    search: [33, 70],
    bulletin: [17, 90],
    archive: [49, 90],
    article: [82, 70],
    message: [82, 90],
  },
  Radial: {
    post: [50, 50],
    main: [50, 30],
    claim: [26, 22],
    reporting: [74, 22],
    search: [16, 50],
    bulletin: [12, 78],
    archive: [36, 78],
    article: [84, 50],
    message: [78, 78],
  },
  Constellation: {
    post: [50, 50],
    main: [49, 71],
    claim: [28, 61],
    reporting: [73, 76],
    search: [16, 37],
    bulletin: [33, 14],
    archive: [58, 16],
    article: [85, 45],
    message: [81, 21],
  },
};
const glyphs = {
  Source: "✦",
  "Main claim": "“",
  Subclaim: "”",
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
  const byId = new Map(points.map((p) => [p.id, p]));
  const links = [];
  function connect(source, target, label, directCitation = false) {
    const el = document.createElementNS(svg.namespaceURI, "path");
    el.setAttribute("class", "edge");
    if (target.id === "archive") el.setAttribute("stroke-dasharray", "6 5");
    const caption = document.createElementNS(svg.namespaceURI, "text");
    caption.textContent = label;
    svg.append(el, caption);
    links.push({ source, target, el, caption, directCitation });
  }
  for (const p of points) {
    const { parent, edge, cites } = records[p.id];
    if (parent) connect(byId.get(parent), p, edge);
    if (cites && records[cites].parent !== p.id)
      connect(p, byId.get(cites), "links to", true);
  }
  function draw() {
    for (const p of points) {
      p.el.style.left = p.x + "px";
      p.el.style.top = p.y + "px";
    }
    for (const { source: s, target: t, el, caption, directCitation } of links) {
      const y = (s.y + t.y) / 2;
      if (directCitation && map.dataset.view === "Pyramid") {
        const x = map.clientWidth * 0.97;
        el.setAttribute(
          "d",
          `M${s.x} ${s.y} C${x} ${s.y},${x} ${s.y},${x} ${y} S${x} ${t.y},${t.x} ${t.y}`,
        );
        caption.setAttribute("x", x - 22);
        caption.setAttribute("y", y);
        continue;
      }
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
      p.el.dataset.below = y <= 50;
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
