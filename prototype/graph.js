import { snapshot, transitions } from "./motion.js";
import { pan } from "./viewport.js";
import { forceSimulation, forceX, forceY, forceCollide } from "d3-force";
import { records as sample } from "./session.js";

import { createLayout } from "./layout.js";
const glyphs = {
  Action: "↗",
  Finding: "◆",
  Source: "✦",
  "Main claim": "“",
  Subclaim: "”",
  Thread: "⑂",
  Question: "?",
  Search:
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10" cy="10" r="6.5"/><path d="M15 15l6 6"/></svg>',
  Evidence: "≡",
  "Fact-check":
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M13 21H4V3h10l5 5v2M14 3v5h5M8 8h2M8 12h3"/><circle cx="16" cy="16" r="4"/><path d="m19 19 3 3"/></svg>',
};

export function graph(
  map,
  onSelect,
  dismiss,
  records = sample,
  previous,
  camera,
) {
  const arrange = camera ? (camera.arrange ??= createLayout()) : createLayout();
  const placements = camera ? (camera.orbitPositions ??= new Map()) : new Map();
  let rings = [];
  function moveToRing(point) {
    const { cx, cy } = rings[0];
    const dx = point.x - cx,
      dy = point.y - cy;
    const distance = Math.hypot(dx, dy);
    const nearest = rings.reduce((best, o) =>
      Math.abs(o.r - distance) < Math.abs(best.r - distance) ? o : best,
    );
    const view = map.dataset.view;
    const pinned = placements.get(view) ?? new Map();
    // Only explicit drag choices constrain the layout. The most recent sets rotation.
    pinned.delete(point.id);
    pinned.set(point.id, {
      level: rings.indexOf(nearest) + 1,
      angle: Math.atan2(dy, dx),
    });
    placements.set(view, pinned);
    signature = undefined;
    layout(view);
  }
  const lifecycle = new AbortController();
  const plane = map.querySelector(".plane");
  const viewport = pan(map, plane, dismiss, lifecycle.signal, camera?.hold);
  const svg = map.querySelector("svg");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const points = Object.entries(records).map(([id, item]) => {
    const el = document.createElement("button");
    el.className = "point";
    el.id = "node-" + id;
    el.dataset.kind = item.kind;
    if (item.inactive) {
      el.dataset.inactive = "";
      el.setAttribute("aria-description", item.inactive);
    }
    const assessment = item.verdict ?? item.stance;
    if (assessment) el.dataset.assessment = assessment;
    const kind = item.kindName ?? item.kind;
    const heading = kind === item.label ? kind : kind + " · " + item.label;
    el.innerHTML =
      '<span class="glyph" aria-hidden="true"></span><span class="metadata"><b></b></span><span class="summary"></span><small></small><time></time>';
    el.querySelector(".glyph").innerHTML =
      typeof item.icon === "function" ? item.icon() : glyphs[item.kind];
    el.querySelector("b").textContent = item.code;
    el.querySelector(".metadata").append(" " + kind);
    el.querySelector(".summary").textContent = item.summary ?? item.detail;
    el.querySelector("small").textContent =
      (item.code && !/^\d+$/.test(item.code) ? item.code + " · " : "") +
      (["Search", "Source"].includes(item.kind) ? kind : item.label);
    if (assessment) {
      const tag = document.createElement("span");
      tag.className = "assessment";
      tag.textContent = item.assessment ?? assessment;
      el.append(tag);
      el.querySelector("small").append(" · " + tag.textContent);
    }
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
        item.place +
        (assessment ? " · " + assessment : ""),
    );
    plane.append(el);
    const p = { id, el };
    function focusCard() {
      camera?.hold();
      viewport.anchor(
        p,
        map.clientWidth / 2,
        map.clientHeight / 2,
        Math.min(
          map.clientWidth / p.width,
          map.clientHeight / p.height,
          Math.max(viewport.scale(), 1.25),
        ),
      );
    }
    el.ondblclick = focusCard;
    el.setAttribute("aria-keyshortcuts", "F");
    el.onkeydown = (e) => {
      if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        e.key.toLowerCase() === "f"
      ) {
        e.preventDefault();
        focusCard();
      }
    };
    let dragged = false;
    el.onclick = (event) => {
      if (!dragged || event.detail === 0) onSelect(id);
    };
    el.onpointerdown = (event) => {
      dragged = false;
      if (
        map.hasAttribute("data-moving") ||
        (map.dataset.view === "Pyramid"
          ? event.pointerType === "touch"
          : !p.level) ||
        !event.isPrimary ||
        event.button !== 0
      )
        return;
      el.setPointerCapture(event.pointerId);
    };
    el.onpointermove = (event) => {
      if (!el.hasPointerCapture(event.pointerId)) return;
      dragged = true;
      const r = plane.getBoundingClientRect();
      const x = el.offsetWidth / 2,
        y = el.offsetHeight / 2;
      p.fx = Math.max(x, (event.clientX - r.left) / viewport.scale());
      p.fy = Math.max(y, (event.clientY - r.top) / viewport.scale());
      if (motion.matches || map.dataset.view !== "Pyramid") {
        p.x = p.fx;
        p.y = p.fy;
        draw();
      } else sim.alphaTarget(0.35).restart();
    };
    el.onlostpointercapture = () => {
      p.fx = p.fy = null;
      if (!dragged) return;
      if (map.dataset.view !== "Pyramid") return moveToRing(p);
      if (motion.matches) {
        signature = undefined;
        layout(map.dataset.view);
      } else sim.alphaTarget(0);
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
    const assessment = records[target.id].inactive
      ? undefined
      : (records[target.id].edgeStance ?? target.el.dataset.assessment);
    if (assessment) {
      el.dataset.assessment = assessment;
      el.setAttribute("aria-label", assessment);
    }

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
    if (assessment) svg.append(el);
    else svg.prepend(el);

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
      const [from, to] = t.id === "main" ? [s, t] : [t, s];
      gradient.setAttribute("x1", from.x);
      gradient.setAttribute("y1", from.y);
      gradient.setAttribute("x2", to.x);
      gradient.setAttribute("y2", to.y);
      el.setAttribute(
        "d",
        ["M", s.x, s.y, "L", ...t.route, t.x, t.y].join(" "),
      );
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
      if (p.el.dataset.assessment)
        dot.dataset.assessment = p.el.dataset.assessment;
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
  const animation = transitions(map, points, draw);
  let signature;
  const guides = document.createElementNS(svg.namespaceURI, "g");
  guides.setAttribute("class", "orbits");
  svg.prepend(guides);
  const controls = document.querySelectorAll("[data-layout]");
  function layout(view, animate = false) {
    const source = previous ?? (animate ? snapshot(points, viewport) : null);
    const changed = map.dataset.view !== view;
    previous = null;
    map.dataset.view = view;

    const width = map.clientWidth,
      height = map.clientHeight;
    if (!width || !height) return;
    const cards = view === "Pyramid";
    for (const button of controls)
      button.setAttribute("aria-pressed", button.dataset.layout === view);
    const dimensions = points.map(({ id, el }) => {
      const label = el.querySelector("small");
      return {
        id,
        width: Math.max(el.offsetWidth, label.offsetWidth),
        height: el.offsetHeight + (cards ? 0 : 2 * (label.offsetHeight + 6)),
      };
    });
    const key = JSON.stringify([
      view,
      width,
      height,
      dimensions,
      motion.matches,
    ]);
    if (key === signature) return;
    signature = key;
    const { nodes, scale, orbits } = arrange(
      records,
      view,
      dimensions,
      width,
      height,
      placements.get(view),
    );
    rings = orbits;
    guides.replaceChildren(
      ...orbits.map(({ cx, cy, r }) => {
        const circle = document.createElementNS(svg.namespaceURI, "circle");
        circle.setAttribute("cx", cx);
        circle.setAttribute("cy", cy);
        circle.setAttribute("r", r);
        return circle;
      }),
    );
    sim.stop().alphaTarget(0);
    const fitted = {};
    nodes.forEach(({ x, y, id }, i) => {
      points[i].level = nodes[i].level;
      Object.assign(points[i], { vx: 0, vy: 0, fx: null, fy: null });
      fitted[id] = [((x * scale) / width) * 100, ((y * scale) / height) * 100];
    });
    sim
      .force("x", forceX((_, i) => nodes[i].x).strength(0.5))
      .force("y", forceY((_, i) => nodes[i].y).strength(0.5));
    viewport.measure(fitted, scale);
    drawOverview(fitted);

    const latest = nodes.at(-1);
    const threads = new Set(
      Object.values(records)
        .map((r) => r.thread)
        .filter(Boolean),
    );
    if (camera?.held && source?.has(nodes[0].id) && !animate) {
      const prior = source.get(nodes[0].id);
      viewport.anchor(nodes[0], prior.x, prior.y, prior.width / nodes[0].width);
    } else if (
      camera &&
      !camera.held &&
      cards &&
      threads.size === 1 &&
      scale < 1
    ) {
      viewport.anchor(
        latest,
        width / 2,
        height * 0.6,
        Math.min(1, width / latest.width),
      );
    }
    const target = viewport.transform();
    if (source && (target.x || target.y)) {
      for (const point of source.values()) {
        point.x -= target.x;
        point.y -= target.y;
        point.route = point.route.map(
          (v, i) => v - (i % 2 ? target.y : target.x),
        );
      }
    }
    animation.start(motion.matches ? null : source, nodes, target.scale);
    if (changed && animate && !motion.matches)
      for (const { el } of points) {
        for (const child of el.children) {
          child
            .getAnimations()
            .filter((a) => a.id === "layout-label")
            .forEach((a) => a.cancel());
          if (child.getClientRects().length)
            child.animate([{ opacity: 0 }, { opacity: 1 }], {
              id: "layout-label",
              duration: 360,
              easing: "ease-in-out",
            });
        }
      }
  }
  for (const button of controls)
    button.onclick = () => layout(button.dataset.layout, true);
  layout(map.dataset.view || "Pyramid");
  document.fonts.ready.then(() => {
    if (!lifecycle.signal.aborted) layout(map.dataset.view);
  });
  const resize = new ResizeObserver(() => layout(map.dataset.view));
  resize.observe(map);
  motion.addEventListener("change", () => layout(map.dataset.view), {
    signal: lifecycle.signal,
  });
  function select(active) {
    const path = new Set();
    for (let id = active; id && !path.has(id); id = records[id]?.parent)
      path.add(id);
    for (const { target, el } of links)
      el.classList.toggle("on-path", path.has(target.id));
    map.classList.toggle("tracing", path.size > 1);

    for (const p of points) {
      p.el.setAttribute("aria-pressed", p.id === active);
      document
        .getElementById("mini-" + p.id)
        ?.classList.toggle("selected", p.id === active);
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
    snapshot: () => snapshot(points, viewport),
    destroy() {
      animation.cancel();
      resize.disconnect();
      lifecycle.abort();
      sim.stop();
      plane.querySelectorAll(".point").forEach((node) => node.remove());
      svg.replaceChildren();
    },
  };
}
