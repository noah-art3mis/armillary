import { forceSimulation, forceX, forceY, forceCollide } from "d3-force";
import { records as sample, relations } from "./session.js";

import { positions } from "./layout.js";
const glyphs = {
  Action: "↗",
  Finding: "◆",
  Source: "✦",
  "Main claim": "“",
  Subclaim: "”",
  Question: "?",
  Search:
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10" cy="10" r="6.5"/><path d="M15 15l6 6"/></svg>',
  Evidence: "≡",
  "Fact-check":
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M13 21H4V3h10l5 5v2M14 3v5h5M8 8h2M8 12h3"/><circle cx="16" cy="16" r="4"/><path d="m19 19 3 3"/></svg>',
};

function pan(map, plane, dismiss, signal) {
  const center = document.getElementById("center-map");
  const mini = document.getElementById("minimap");
  const frame = mini.querySelector("rect");
  const toggle = document.getElementById("pan-mode");
  toggle.onclick = () => {
    const enabled = map.classList.toggle("panning");
    toggle.setAttribute("aria-pressed", enabled);
  };
  let x = 0,
    y = 0,
    start;
  let extent;
  function measure(anchors) {
    const coords = Object.values(anchors);
    extent = {
      left: Math.min(0, ...coords.map(([x]) => x - 5)),
      right: Math.max(100, ...coords.map(([x]) => x + 5)),
      top: Math.min(0, ...coords.map(([, y]) => y * 0.6 - 4)),
      bottom: Math.max(60, ...coords.map(([, y]) => y * 0.6 + 4)),
    };
    reset();
  }
  function move(dx, dy) {
    x = dx;
    y = dy;
    plane.style.translate = x + "px " + y + "px";
    const w = map.clientWidth,
      h = map.clientHeight;
    if (w && h) {
      frame.setAttribute("x", (-100 * x) / w);
      frame.setAttribute("y", (-60 * y) / h);
      frame.setAttribute("width", 100);
      frame.setAttribute("height", 60);
      const vx = (-100 * x) / w,
        vy = (-60 * y) / h;
      const left = Math.min(extent.left, vx) - 4,
        top = Math.min(extent.top, vy) - 4;
      mini
        .querySelector("svg")
        .setAttribute(
          "viewBox",
          [
            left,
            top,
            Math.max(extent.right, vx + 100) + 4 - left,
            Math.max(extent.bottom, vy + 60) + 4 - top,
          ].join(" "),
        );
    }
    for (const point of plane.querySelectorAll(".point")) {
      point.dataset.below = point.offsetTop + y <= map.clientHeight / 2;
    }
  }
  const reset = () => move(0, 0);
  center.onclick = reset;
  mini.onclick = (event) => {
    if (!event.detail) return reset();
    const svg = mini.querySelector("svg");
    const target = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      svg.getScreenCTM().inverse(),
    );
    move(
      (0.5 - target.x / 100) * map.clientWidth,
      (0.5 - target.y / 60) * map.clientHeight,
    );
  };
  map.closest(".canvas").addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Home") {
        event.preventDefault();
        reset();
      }
    },
    { signal },
  );
  map.onpointerdown = (event) => {
    if (
      (event.pointerType === "touch" && !map.classList.contains("panning")) ||
      event.button !== 0 ||
      !event.isPrimary ||
      event.target.closest("button")
    )
      return;
    start = { x: event.clientX - x, y: event.clientY - y, moved: false };
    map.setPointerCapture(event.pointerId);
  };
  map.onpointermove = (event) => {
    if (!map.hasPointerCapture(event.pointerId)) return;
    start.moved = true;
    move(event.clientX - start.x, event.clientY - start.y);
  };
  map.onpointerup = (event) => {
    if (map.hasPointerCapture(event.pointerId) && !start.moved) dismiss();
  };
  function reveal(point) {
    const box = point.getBoundingClientRect();
    const bounds = map.getBoundingClientRect();
    if (
      box.left < bounds.left ||
      box.top < bounds.top ||
      box.right > bounds.right ||
      box.bottom > bounds.bottom
    )
      move(
        bounds.width / 2 - point.offsetLeft,
        bounds.height / 2 - point.offsetTop,
      );
  }
  map.addEventListener(
    "focusin",
    (event) => {
      if (event.target.matches(".point")) reveal(event.target);
    },
    { signal },
  );
  return { reset, reveal, measure };
}

export function graph(map, onSelect, dismiss, records = sample, layouts) {
  const lifecycle = new AbortController();
  const plane = map.querySelector(".plane");
  const viewport = pan(map, plane, dismiss, lifecycle.signal);
  const svg = map.querySelector("svg");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const points = Object.entries(records).map(([id, item]) => {
    const el = document.createElement("button");
    el.className = "point";
    el.id = "node-" + id;
    el.dataset.kind = item.kind;
    const heading =
      item.kind === item.label ? item.kind : item.kind + " · " + item.label;
    el.innerHTML =
      '<span class="glyph" aria-hidden="true"></span><span class="metadata"><b></b></span><span class="summary"></span><small></small><time></time>';
    el.querySelector(".glyph").innerHTML = glyphs[item.kind];
    el.querySelector("b").textContent = item.code;
    el.querySelector(".metadata").append(" " + item.kind);
    el.querySelector(".summary").textContent = item.summary ?? item.detail;
    el.querySelector("small").textContent =
      item.code +
      " · " +
      (["Search", "Source"].includes(item.kind) ? item.kind : item.label);
    el.querySelector("time").textContent = [item.date, item.place]
      .filter(Boolean)
      .join(" · ");
    if (item.skills?.length) {
      const tag = document.createElement("span");
      tag.className = "skill-tag";
      tag.textContent = item.skills.join(" · ");
      el.append(tag);
      el.title = tag.textContent;
    }
    if (records === sample) {
      const pairs = document.createElement("span");
      pairs.className = "pairs";
      const outgoing = relations[id].filter((edge) => !edge.reverse);
      for (const { predicate, to } of outgoing.length
        ? outgoing
        : relations[id]) {
        const pair = document.createElement("span");
        pair.textContent = predicate + " " + records[to].code;
        pairs.append(pair);
      }
      el.append(pairs);
    }
    el.setAttribute(
      "aria-label",
      item.code +
        " " +
        heading +
        ". " +
        (item.summary ?? item.detail) +
        " " +
        item.date +
        " " +
        item.place,
    );
    plane.append(el);
    const p = { id, el };
    let dragged = false;
    el.onclick = (event) => {
      if (!dragged || event.detail === 0) onSelect(id);
    };
    el.onpointerdown = (event) => {
      dragged = false;
      if (map.dataset.view !== "Pyramid" || event.pointerType === "touch")
        return;
      el.setPointerCapture(event.pointerId);
    };
    el.onpointermove = (event) => {
      if (!el.hasPointerCapture(event.pointerId)) return;
      dragged = true;
      const r = plane.getBoundingClientRect();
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
  const defs = document.createElementNS(svg.namespaceURI, "defs");
  svg.prepend(defs);
  function connect(source, target) {
    const el = document.createElementNS(svg.namespaceURI, "path");
    el.setAttribute("class", "edge");
    el.dataset.target = target.id;
    const gradient = document.createElementNS(
      svg.namespaceURI,
      "linearGradient",
    );
    gradient.id = "fill-" + target.id;
    gradient.setAttribute("gradientUnits", "userSpaceOnUse");
    for (const color of ["var(--a)", "var(--muted)"]) {
      const stop = document.createElementNS(svg.namespaceURI, "stop");
      stop.style.stopColor = color;
      gradient.append(stop);
    }
    defs.append(gradient);
    if (records[target.id].edge === "cites") el.dataset.relation = "cites";
    svg.append(el);
    source.children = (source.children ?? 0) + 1;
    links.push({ source, target, el, gradient });
  }
  for (const p of points) {
    const { parent } = records[p.id];
    if (parent) connect(byId.get(parent), p);
  }
  function draw() {
    for (const p of points) {
      p.el.style.left = p.x + "px";
      p.el.style.top = p.y + "px";
    }
    for (const { source: s, target: t, el, gradient } of links) {
      const y = (s.y + t.y) / 2;
      const [from, to] = t.id === "main" ? [s, t] : [t, s];
      gradient.setAttribute("x1", from.x);
      gradient.setAttribute("y1", from.y);
      gradient.setAttribute("x2", to.x);
      gradient.setAttribute("y2", to.y);
      const path =
        map.dataset.view === "Pyramid"
          ? `M${s.x} ${s.y} C${s.x} ${y},${t.x} ${y},${t.x} ${t.y}`
          : map.dataset.view === "Constellation" &&
              s.children === 1 &&
              records[s.id].kind !== "Source" &&
              records[s.id].kind !== "Main claim"
            ? `M${s.x} ${s.y} Q${(s.x + t.x) / 2 + (t.y - s.y) * 0.2} ${y - (t.x - s.x) * 0.2} ${t.x} ${t.y}`
            : `M${s.x} ${s.y} L${t.x} ${t.y}`;
      el.setAttribute("d", path);
    }
  }
  const sim = forceSimulation(points)
    .stop()
    .velocityDecay(0.75)
    .force("collide", forceCollide(32))
    .on("tick", draw);
  const overview = document.querySelector("#minimap g");
  function drawOverview(anchors) {
    overview.replaceChildren();
    for (const { source, target } of links) {
      const line = document.createElementNS(svg.namespaceURI, "line");
      for (const [index, p] of [source, target].entries()) {
        const [x, y] = anchors[p.id];
        line.setAttribute("x" + (index + 1), x);
        line.setAttribute("y" + (index + 1), y * 0.6);
      }
      overview.append(line);
    }
    for (const p of points) {
      const dot = document.createElementNS(svg.namespaceURI, "circle");
      dot.id = "mini-" + p.id;
      dot.setAttribute("cx", anchors[p.id][0]);
      dot.setAttribute("cy", anchors[p.id][1] * 0.6);
      dot.setAttribute("r", 3);
      dot.classList.toggle(
        "selected",
        p.el.getAttribute("aria-pressed") === "true",
      );
      overview.append(dot);
    }
  }
  const controls = document.querySelectorAll("[data-layout]");
  function layout(view) {
    map.dataset.view = view;
    const { anchors, minHeight, cardWidth } =
      layouts && view === "Pyramid"
        ? { anchors: layouts.Pyramid, minHeight: 0 }
        : positions(records, view, map.clientWidth, map.clientHeight);
    map.style.minHeight = minHeight ? minHeight + "px" : "";
    if (cardWidth) map.style.setProperty("--card-width", cardWidth + "px");
    viewport.measure(anchors);
    drawOverview(anchors);
    for (const p of points) {
      const [, y] = anchors[p.id];

      p.el.dataset.below = y <= 50;
    }
    for (const button of controls)
      button.setAttribute("aria-pressed", button.dataset.layout === view);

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
  layout(map.dataset.view || "Pyramid");
  const resize = new ResizeObserver(() => layout(map.dataset.view));
  resize.observe(map);
  motion.addEventListener("change", () => layout(map.dataset.view), {
    signal: lifecycle.signal,
  });
  function select(active) {
    for (const p of points) {
      p.el.setAttribute("aria-pressed", p.id === active);
      document
        .getElementById("mini-" + p.id)
        .classList.toggle("selected", p.id === active);
      if (p.id === active) viewport.reveal(p.el);
    }
  }
  function fill(completed, current = [], progress = 0) {
    for (const { target, el, gradient } of links) {
      const filling = current.includes(target.id);
      el.classList.toggle("lit", completed.includes(target.id));
      el.classList.toggle("filling", filling);
      if (filling) {
        for (const stop of gradient.children)
          stop.setAttribute("offset", progress);
        el.style.stroke = "url(#" + gradient.id + ")";
      } else el.style.removeProperty("stroke");
    }
  }
  return {
    select,
    fill,
    recenter: viewport.reset,
    destroy() {
      resize.disconnect();
      lifecycle.abort();
      sim.stop();
      plane.querySelectorAll(".point").forEach((node) => node.remove());
      svg.replaceChildren();
    },
  };
}
