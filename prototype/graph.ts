import { mount, unmount } from "svelte";
import GraphCards from "../ui/GraphCards.svelte";
import { workbenchControls, cardAssessment } from "../ui/graph-state.svelte.ts";
import type { SimulationNodeDatum } from "d3-force";
import type { XY, Pins, Anchors } from "./layout/types.ts";
import { snapshot, transitions } from "./motion.ts";
import { pan } from "./viewport.ts";
import { forceSimulation, forceX, forceY, forceCollide } from "d3-force";
import { records as sample } from "./session.ts";
import { createLayout } from "./layout/index.ts";

export type Card = {
  kind: string;
  label: string;
  code: string;
  parent?: string;
  thread?: string;
  inactive?: string;
  summary?: string;
  detail?: string;
  assessment?: string;
  stance?: string;
  edgeStance?: string;
  edgeLabel?: string;
  edge?: string;
  icon?: () => string;
  verdict?: string;
  kindName?: string;
  date?: string;
  place?: string;
  skills?: string[];
  otherParents?: string[];
  tier?: number;
  detached?: boolean;
};
export type GraphPoint = SimulationNodeDatum &
  XY & {
    id: string;
    el: HTMLButtonElement;
    width: number;
    height: number;
    route: number[];
    otherRoutes?: Map<string, number[]>;
    edge?: { parent: string; el: SVGPathElement };
  };
type GraphLink = {
  source: GraphPoint;
  target: GraphPoint;
  el: SVGPathElement;
  gradient: SVGLinearGradientElement;
};
export type Camera = {
  held?: boolean;
  singleBranch?: boolean;
  hold: () => void;
  arrange?: ReturnType<typeof createLayout>;
  positions?: Map<string, Pins>;
};

const dragTolerance = 6; // CSS pixels from pointer-down, independent of map zoom.

export function graph(
  map: HTMLElement,
  onSelect: (id: string, event: MouseEvent) => void,
  dismiss: () => void,
  records: Record<string, Card> = sample,
  {
    redraw,
    previous,
    camera,
    decorateLinks,
    controls = workbenchControls,
  }: {
    redraw?: () => void;
    previous?: ReturnType<typeof snapshot> | null;
    camera?: Camera;
    decorateLinks?: (
      links: GraphLink[],
      motion: MediaQueryList,
      signal: AbortSignal,
    ) => void;
    controls?: typeof workbenchControls;
  } = {},
) {
  const arrange = camera ? (camera.arrange ??= createLayout()) : createLayout();
  const placements = camera
    ? (camera.positions ??= new Map<string, Pins>())
    : new Map<string, Pins>();
  let origin: XY, captured: HTMLButtonElement | undefined;
  // Project an obstructed drag onto the edge of the neighbouring label.
  // Keep the last clear position if the projection hits another neighbour.
  function clearDrag(point: GraphPoint, x: number, y: number) {
    const others = points.filter((other) => other !== point);
    const hit = (p: GraphPoint) =>
      Math.abs(x - p.x) < (p.width + point.width) / 2 &&
      Math.abs(y - p.y) < (p.height + point.height) / 2;
    const obstacle = others.find(hit);
    if (!obstacle) return { x, y };
    const dx = x - obstacle.x,
      dy = y - obstacle.y;
    const width = (obstacle.width + point.width) / 2,
      height = (obstacle.height + point.height) / 2;
    if (width - Math.abs(dx) < height - Math.abs(dy))
      x = obstacle.x + Math.sign(dx || point.x - obstacle.x || 1) * width;
    else y = obstacle.y + Math.sign(dy || point.y - obstacle.y || 1) * height;
    return others.some(hit) ? point : { x, y };
  }
  const evidence = Object.values(records).some((card) => card.tier === 0);
  const placementKey = (view: string) =>
    view === "Constellation" && evidence ? "Evidence" : view;
  function movePoint(point: GraphPoint) {
    const view = map.dataset.view!;
    previous = snapshot(points, viewport);
    const pinned = placements.get(placementKey(view)) ?? new Map<string, XY>();
    pinned.set(point.id, { x: point.x - origin.x, y: point.y - origin.y });
    placements.set(placementKey(view), pinned);
    signature = undefined;
    layout(view);
  }
  const lifecycle = new AbortController();
  const plane = map.querySelector<HTMLElement>(".plane")!;
  const viewport = pan(
    map,
    plane,
    dismiss,
    lifecycle.signal,
    controls,
    camera?.hold,
  );
  const svg = map.querySelector("svg")!;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let dragged = false;
  const cardsView = mount(GraphCards, {
    target: plane,
    props: {
      records,
      // A replaced card no longer carries the geometry and pointer handlers of its predecessor.
      mounted() {
        queueMicrotask(() => {
          if (
            !lifecycle.signal.aborted &&
            map.isConnected &&
            !points[0].el.isConnected
          )
            redraw?.();
        });
      },
      select(id: string, event: MouseEvent) {
        if (!dragged || event.detail === 0) onSelect(id, event);
      },
      focus: focusCard,
    },
  });
  function focusCard(id: string) {
    const p = byId.get(id)!;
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
  const elements = plane.querySelectorAll<HTMLButtonElement>(".point");
  const points = Object.entries(records).map(([id, item], i) => {
    const el = elements[i];
    // D3 assigns initial coordinates and the first layout supplies dimensions and routes.
    const p = { id, el } as GraphPoint;
    let press: (XY & { id: number }) | undefined;
    el.onpointerdown = (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      dragged = false;
      if (
        map.hasAttribute("data-moving") ||
        (map.dataset.view === "Pyramid"
          ? event.pointerType === "touch"
          : !item.parent)
      )
        return;
      press = { id: event.pointerId, x: event.clientX, y: event.clientY };
      el.setPointerCapture(event.pointerId);
      captured = el;
    };
    el.onpointermove = (event) => {
      if (
        press?.id !== event.pointerId ||
        !el.hasPointerCapture(event.pointerId)
      )
        return;
      if (
        !dragged &&
        Math.hypot(event.clientX - press.x, event.clientY - press.y) <=
          dragTolerance
      )
        return;
      dragged = true;
      const r = plane.getBoundingClientRect();
      const x = el.offsetWidth / 2,
        y = el.offsetHeight / 2;
      p.fx = Math.max(x, (event.clientX - r.left) / viewport.scale());
      p.fy = Math.max(y, (event.clientY - r.top) / viewport.scale());
      if (map.dataset.view === "Constellation") {
        const clear = clearDrag(p, p.fx, p.fy);
        p.fx = clear.x;
        p.fy = clear.y;
      }
      if (motion.matches || map.dataset.view !== "Pyramid") {
        p.x = p.fx;
        p.y = p.fy;
        draw();
      } else sim.alphaTarget(0.35).restart();
    };
    el.onlostpointercapture = (event) => {
      if (press?.id !== event.pointerId) return;
      captured = undefined;
      press = undefined;
      p.fx = p.fy = null;
      if (!dragged) return;
      if (map.dataset.view !== "Pyramid") return movePoint(p);
      if (motion.matches) {
        signature = undefined;
        layout(map.dataset.view!);
      } else sim.alphaTarget(0);
    };
    return p;
  });
  const byId = new Map(points.map((p) => [p.id, p]));
  const links: GraphLink[] = [];
  const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
  svg.prepend(defs);
  function connect(source: GraphPoint, target: GraphPoint) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", "path");
    el.setAttribute("class", "edge");
    el.dataset.target = target.id;
    el.dataset.source = source.id;
    const assessment = records[target.id].inactive
      ? undefined
      : (records[target.id].edgeStance ?? cardAssessment(records[target.id]));
    if (assessment) {
      el.dataset.assessment = assessment;
      el.setAttribute("aria-label", records[target.id].edgeLabel ?? assessment);
    }

    const gradient = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "linearGradient",
    );
    gradient.id =
      "fill-" + target.id + (target.edge ? "-via-" + source.id : "");
    gradient.setAttribute("gradientUnits", String("userSpaceOnUse"));
    for (const color of ["var(--a)", "var(--muted)"]) {
      const stop = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "stop",
      );
      stop.style.stopColor = color;
      gradient.append(stop);
    }
    defs.append(gradient);
    if (records[target.id].edge === "cites") el.dataset.relation = "cites";
    if (assessment) svg.append(el);
    else svg.prepend(el);

    target.edge ??= { parent: source.id, el };
    links.push({ source, target, el, gradient });
  }
  for (const p of points) {
    const { parent } = records[p.id];
    if (parent && !records[p.id].detached) connect(byId.get(parent)!, p);
    for (const id of records[p.id].otherParents ?? [])
      connect(byId.get(id)!, p);
  }
  decorateLinks?.(links, motion, lifecycle.signal);
  function draw() {
    for (const p of points) {
      p.el.style.left = p.x + "px";
      p.el.style.top = p.y + "px";
    }
    for (const { source: s, target: t, el, gradient } of links) {
      const [from, to] = t.id === "main" ? [s, t] : [t, s];
      gradient.setAttribute("x1", String(from.x));
      gradient.setAttribute("y1", String(from.y));
      gradient.setAttribute("x2", String(to.x));
      gradient.setAttribute("y2", String(to.y));
      el.setAttribute(
        "d",
        [
          "M",
          s.x,
          s.y,
          "L",
          ...(t.edge?.el === el
            ? t.route
            : map.dataset.view === "Pyramid" && s.y !== t.y
              ? [s.x, (s.y + t.y) / 2, t.x, (s.y + t.y) / 2]
              : map.hasAttribute("data-moving")
                ? []
                : (t.otherRoutes?.get(s.id) ?? [])),
          t.x,
          t.y,
        ].join(" "),
      );
    }
  }
  const sim = forceSimulation(points)
    .stop()
    .velocityDecay(0.75)
    .force("collide", forceCollide(32))
    .on("tick", draw);
  const scope = map.closest("main")!;
  const overview = scope.querySelector('[data-camera="minimap"] g')!;
  function drawOverview(anchors: Anchors) {
    overview.replaceChildren();
    for (const { source, target } of links) {
      const line = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "line",
      );
      for (const [index, p] of [source, target].entries()) {
        const [x, y] = anchors[p.id];
        line.setAttribute("x" + (index + 1), String(x));
        line.setAttribute("y" + (index + 1), String(y * 0.6));
      }
      overview.append(line);
    }
    for (const p of points) {
      const dot = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "circle",
      );
      dot.id = "mini-" + p.id;
      const assessment = cardAssessment(records[p.id]);
      if (assessment) dot.dataset.assessment = assessment;
      dot.setAttribute("cx", String(anchors[p.id][0]));
      dot.setAttribute("cy", String(anchors[p.id][1] * 0.6));
      dot.setAttribute("r", String(3));
      dot.classList.toggle("selected", cardsView.selected() === p.id);
      overview.append(dot);
    }
  }
  const animation = transitions(map, points, draw);
  let signature: string | undefined;

  function layout(view: string, animate = false) {
    const source = previous ?? (animate ? snapshot(points, viewport) : null);
    const changed = map.dataset.view !== view;
    previous = null;
    map.dataset.view = view;

    const width = map.clientWidth,
      height = map.clientHeight;
    if (!width || !height) return;
    const cards = view === "Pyramid";
    controls.layout = view;
    const dimensions = points.map(({ id, el }) => {
      const label = el.querySelector("small")!;
      return {
        id,
        boxWidth: el.offsetWidth,
        boxHeight: el.offsetHeight,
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
    const { nodes, scale, rings } = arrange(
      records,
      view,
      dimensions,
      width,
      height,
      placements.get(placementKey(view)),
    );
    origin = nodes.find((n) => !n.parent)!;
    svg.querySelectorAll(".tier-ring").forEach((ring) => ring.remove());
    for (const radius of rings) {
      const ring = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "circle",
      );
      ring.classList.add("tier-ring");
      ring.setAttribute("cx", String(origin.x));
      ring.setAttribute("cy", String(origin.y));
      ring.setAttribute("r", String(radius));
      svg.prepend(ring);
    }
    sim.stop().alphaTarget(0);
    const fitted: Anchors = {};
    nodes.forEach(({ x, y, id }, i) => {
      Object.assign(points[i], { vx: 0, vy: 0, fx: null, fy: null });
      fitted[id] = [((x * scale) / width) * 100, ((y * scale) / height) * 100];
    });
    sim
      .force("x", forceX((_, i) => nodes[i].x).strength(0.5))
      .force("y", forceY((_, i) => nodes[i].y).strength(0.5));
    viewport.measure(fitted, scale);
    drawOverview(fitted);

    const latest = nodes.at(-1)!;
    const threads = new Set(
      Object.values(records)
        .map((card) => card.thread)
        .filter(Boolean),
    );
    const singleBranch = camera?.singleBranch ?? threads.size === 1;
    if (camera?.held && source?.has(nodes[0].id) && !animate) {
      const prior = source.get(nodes[0].id)!;
      viewport.anchor(nodes[0], prior.x, prior.y, prior.width / nodes[0].width);
    } else if (camera && !camera.held && cards && singleBranch && scale < 1) {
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
  controls.choose = (view) => layout(view, true);
  layout(controls.layout);
  document.fonts.ready.then(() => {
    if (!lifecycle.signal.aborted) layout(map.dataset.view!);
  });
  const resize = new ResizeObserver(() => layout(map.dataset.view!));
  resize.observe(map);
  motion.addEventListener("change", () => layout(map.dataset.view!), {
    signal: lifecycle.signal,
  });
  function select(active?: string | null) {
    const path = new Set<string>();
    if (active) path.add(active);
    for (const id of path) {
      const card = records[id];
      if (card?.parent) path.add(card.parent);
      for (const parent of card?.otherParents ?? []) path.add(parent);
    }
    for (const { source, target, el } of links)
      el.classList.toggle(
        "on-path",
        path.has(target.id) ||
          (!!records[target.id].otherParents && source.id === active),
      );
    controls.tracing = path.size > 1;

    cardsView.highlight(active);
    for (const p of points) {
      document
        .getElementById("mini-" + p.id)
        ?.classList.toggle("selected", p.id === active);
      if (p.id === active) viewport.reveal(p.el);
    }
  }
  function fill(completed: string[], current: string[] = [], progress = 0) {
    for (const { target, el, gradient } of links) {
      const filling = current.includes(target.id);
      el.classList.toggle("lit", completed.includes(target.id));
      el.classList.toggle("filling", filling);
      if (filling) {
        for (const stop of gradient.children)
          stop.setAttribute("offset", String(progress));
        el.style.stroke = "url(#" + gradient.id + ")";
      } else el.style.removeProperty("stroke");
    }
  }
  return {
    select,
    layout,
    fill,
    get captured() {
      return captured;
    },
    recenter: viewport.reset,
    snapshot: () => snapshot(points, viewport),
    destroy() {
      animation.cancel();
      resize.disconnect();
      lifecycle.abort();
      sim.stop();
      controls.choose = undefined;
      controls.tracing = false;
      void unmount(cardsView);
      svg.replaceChildren();
    },
  };
}
