import type { XY, Anchors } from "./layout/types.ts";
export function pan(
  map: HTMLElement,
  plane: HTMLElement,
  dismiss: () => void,
  signal: AbortSignal,
  hold = () => {},
) {
  const control = (name: string) =>
    map
      .closest("main")!
      .querySelector<HTMLElement>('[data-camera="' + name + '"]')!;
  const center = control("center-map");
  const mini = control("minimap");
  const frame = mini.querySelector("rect")!;
  const toggle = control("pan-mode");
  toggle.onclick = () => {
    const enabled = map.classList.toggle("panning");
    toggle.setAttribute("aria-pressed", String(enabled));
  };
  let x = 0,
    y = 0,
    start: XY & { moved: boolean };
  let extent: { left: number; right: number; top: number; bottom: number },
    fit = 1,
    zoom = 1;
  function measure(anchors: Anchors, scale: number) {
    fit = scale;
    const coords = Object.values(anchors);
    extent = {
      left: Math.min(0, ...coords.map(([x]) => x - 5)),
      right: Math.max(100, ...coords.map(([x]) => x + 5)),
      top: Math.min(0, ...coords.map(([, y]) => y * 0.6 - 4)),
      bottom: Math.max(60, ...coords.map(([, y]) => y * 0.6 + 4)),
    };
    reset();
  }
  function move(dx: number, dy: number) {
    x = dx;
    y = dy;
    plane.style.scale = String(fit * zoom);
    plane.style.translate = x + "px " + y + "px";
    const w = map.clientWidth * zoom,
      h = map.clientHeight * zoom;
    if (w && h) {
      frame.setAttribute("x", String((-100 * x) / w));
      frame.setAttribute("y", String((-60 * y) / h));
      frame.setAttribute("width", String(100 / zoom));
      frame.setAttribute("height", String(60 / zoom));
      const vx = (-100 * x) / w,
        vy = (-60 * y) / h;
      const left = Math.min(extent.left, vx) - 4,
        top = Math.min(extent.top, vy) - 4;
      mini
        .querySelector("svg")!
        .setAttribute(
          "viewBox",
          [
            left,
            top,
            Math.max(extent.right, vx + 100 / zoom) + 4 - left,
            Math.max(extent.bottom, vy + 60 / zoom) + 4 - top,
          ].join(" "),
        );
    }
    for (const point of plane.querySelectorAll<HTMLElement>(".point")) {
      point.dataset.below = String(
        point.offsetTop * fit * zoom + y <= map.clientHeight / 2,
      );
    }
  }
  const reset = () => {
    zoom = 1;
    move(0, 0);
  };
  function magnify(
    ratio: number,
    cx = map.clientWidth / 2,
    cy = map.clientHeight / 2,
  ) {
    if (!(ratio > 0 && Number.isFinite(zoom * ratio) && zoom * ratio > 0))
      return;
    hold();
    zoom *= ratio;
    move(cx + (x - cx) * ratio, cy + (y - cy) * ratio);
  }
  map.addEventListener(
    "wheel",
    (event) => {
      if (!event.deltaY) return;
      event.preventDefault();
      const r = map.getBoundingClientRect();
      const unit =
        event.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? parseFloat(getComputedStyle(map).lineHeight)
          : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? r.height
            : 1;
      magnify(
        Math.exp((-event.deltaY * unit) / r.height),
        event.clientX - r.left,
        event.clientY - r.top,
      );
    },
    { signal, passive: false },
  );
  let distance: number | undefined;
  function pinch(event: TouchEvent) {
    if (event.touches.length !== 2) {
      distance = undefined;
      return;
    }
    const [a, b] = event.touches;
    const next = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    if (event.cancelable) event.preventDefault();
    if (distance) {
      const r = map.getBoundingClientRect();
      magnify(
        next / distance,
        (a.clientX + b.clientX) / 2 - r.left,
        (a.clientY + b.clientY) / 2 - r.top,
      );
    }
    distance = next;
  }
  for (const type of [
    "touchstart",
    "touchmove",
    "touchend",
    "touchcancel",
  ] as const)
    map.addEventListener(type, pinch, { signal, passive: false });
  control("zoom-in").onclick = () => magnify(1.25);
  control("zoom-out").onclick = () => magnify(1 / 1.25);
  center.onclick = reset;
  mini.onclick = (event) => {
    hold();
    if (!event.detail) return reset();
    const svg = mini.querySelector("svg")!;
    const target = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      svg.getScreenCTM()!.inverse(),
    );
    move(
      (0.5 - (zoom * target.x) / 100) * map.clientWidth,
      (0.5 - (zoom * target.y) / 60) * map.clientHeight,
    );
  };
  map.closest<HTMLElement>(".canvas")!.addEventListener(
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
      (event.target as Element).closest("button")
    )
      return;
    start = { x: event.clientX - x, y: event.clientY - y, moved: false };
    map.setPointerCapture(event.pointerId);
  };
  map.onpointermove = (event) => {
    if (!map.hasPointerCapture(event.pointerId)) return;
    hold();
    start.moved = true;
    move(event.clientX - start.x, event.clientY - start.y);
  };
  map.onpointerup = (event) => {
    if (map.hasPointerCapture(event.pointerId) && !start.moved) dismiss();
  };
  function reveal(point: HTMLElement) {
    const box = point.getBoundingClientRect();
    const bounds = map.getBoundingClientRect();
    if (
      box.left < bounds.left ||
      box.top < bounds.top ||
      box.right > bounds.right ||
      box.bottom > bounds.bottom
    )
      move(
        bounds.width / 2 - point.offsetLeft * fit * zoom,
        bounds.height / 2 - point.offsetTop * fit * zoom,
      );
  }
  map.addEventListener(
    "focusin",
    (event) => {
      if (event.target instanceof HTMLElement && event.target.matches(".point"))
        reveal(event.target);
    },
    { signal },
  );
  return {
    reset,
    reveal,
    measure,
    anchor(node: XY, sx: number, sy: number, scale: number) {
      zoom = scale / fit;
      move(sx - node.x * scale, sy - node.y * scale);
    },
    scale: () => fit * zoom,
    transform: () => ({ x, y, scale: fit * zoom }),
  };
}
