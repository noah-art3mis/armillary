import { homeState } from "./home-state.svelte.ts";
import { element as $ } from "./elements.ts";
import { catalog } from "./star-data.ts";
import { figures, chart } from "./constellations.ts";
import {
  ShaderMount,
  meshGradientFragmentShader,
  getShaderColorFromString,
} from "@paper-design/shaders";

type Star = {
  left: number;
  top: number;
  x: number;
  y: number;
  size: number;
  radius: number;
  inverseDepth: number;
  stagger: number;
} & (
  | {
      button: HTMLButtonElement;
      color: string;
      highlight: boolean;
      phase?: never;
    }
  | { button?: never; color?: never; highlight?: never; phase: number }
);

function paper(
  element: HTMLElement,
  colors: ReturnType<typeof getShaderColorFromString>[],
) {
  try {
    return new ShaderMount(
      element,
      meshGradientFragmentShader,
      {
        u_colors: colors,
        u_colorsCount: colors.length,
        u_distortion: 0.7,
        u_swirl: 0.4,
        u_grainMixer: 0.25,
        u_grainOverlay: 0.16,
        u_scale: 1,
        u_rotation: 0,
        u_fit: 2,
        u_offsetX: 0,
        u_offsetY: 0,
        u_originX: 0.5,
        u_originY: 0.5,
        u_worldWidth: 0,
        u_worldHeight: 0,
      },
      undefined,
      0,
    );
  } catch {
    // Paper needs WebGL 2. Keep the theme background on unsupported devices.
    element.replaceChildren();
  }
}

function starButtons() {
  const tip = $("star-tip");
  return {
    hide: () => tip.hidePopover(),
    stars: figures.map((figure) =>
      chart(figure).map((point) => ({
        ...point,
        button: $<HTMLButtonElement>("star-" + point.hip),
        highlight: point.hip === figure.highlight,
        color: catalog[point.hip][2],
      })),
    ),
  };
}
// CSS runs the same timeline backwards on return, including the fade.
function travelAnimation(element: HTMLElement) {
  return element
    .getAnimations()
    .find((a) => "animationName" in a && a.animationName === "sky-travel");
}

// A figure shares one depth so the projected stars keep their relative spacing.
export function perspective(inverseDepth: number, travel: number) {
  return 1 / (1 - inverseDepth * travel);
}

export function project(
  field: Star[],
  width: number,
  height: number,
  progress: number,
  updateButtons = false,
) {
  const cx = width / 2,
    cy = height / 2;
  for (const star of field) {
    // Reversing progress also reverses the order in which the layers move.
    const u = Math.min(1, Math.max(0, (progress - 0.12 * star.stagger) / 0.88));
    const travel = u * u * (3 - 2 * u);
    const scale = perspective(star.inverseDepth, travel);
    const angle = travel * (0.018 + star.inverseDepth * 0.09);
    const cos = Math.cos(angle),
      sin = Math.sin(angle);
    const dx = star.left - cx + travel * star.inverseDepth * width * 0.14;
    const dy = star.top - cy;
    star.x = cx + (dx * cos - dy * sin) * scale;
    star.y = cy + (dx * sin + dy * cos) * scale;
    star.size = star.radius * scale;
    if (star.button && updateButtons)
      star.button.style.transform =
        "translate(" + star.x + "px," + star.y + "px)";
  }
}

export function homeSky(canvas: HTMLCanvasElement, motion: MediaQueryList) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const backdrop = $("mesh");
  let width: number,
    height: number,
    stars: Star[],
    lines: Star[][],
    accent: string,
    shader: ShaderMount | undefined;
  function theme() {
    const style = getComputedStyle(canvas);
    accent = style.getPropertyValue("--a");
    const colors = ["--paper", "--sky-cool", "--paper", "--sky-warm"].map(
      (key) => getShaderColorFromString(style.getPropertyValue(key).trim()),
    );
    if (shader) shader.setUniforms({ u_colors: colors });
    else shader = paper(backdrop, colors);
  }

  const targets = starButtons();
  function paint(
    pen: CanvasRenderingContext2D,
    field: Star[],
    paths: Star[][],
    pointer: { x: number; y: number } | null = null,
  ) {
    pen.strokeStyle = accent;
    pen.globalAlpha = 0.49;
    pen.lineWidth = 0.9;
    for (const line of paths) {
      pen.beginPath();
      for (const { x, y } of line) pen.lineTo(x, y);
      pen.stroke();
    }
    for (const { x, y, size, highlight, color, phase, button } of field) {
      const light = pointer
        ? Math.max(0, 1 - Math.hypot(pointer.x - x, pointer.y - y) / 150)
        : 0;
      pen.globalAlpha = button
        ? 1
        : 0.65 + 0.14 * Math.sin(phase) + light * 0.2;
      pen.fillStyle = color ?? "#f4f6ff";
      if (button) {
        pen.shadowColor = color;
        pen.shadowBlur = 8 * devicePixelRatio;
      }
      const r = size * (1 + light * 0.45);
      pen.beginPath();
      if (highlight) {
        pen.moveTo(x, y - r * 4);
        pen.quadraticCurveTo(x, y, x + 3 * r, y);
        pen.quadraticCurveTo(x, y, x, y + 4 * r);
        pen.quadraticCurveTo(x, y, x - 3 * r, y);
        pen.quadraticCurveTo(x, y, x, y - 4 * r);
      } else pen.arc(x, y, r, 0, 2 * Math.PI);
      pen.fill();
      if (button) pen.shadowBlur = 0;
    }
  }
  let pointer: { x: number; y: number } | null = null,
    frame: number | undefined;
  const repaint = () => {
    frame = undefined;
    ctx.clearRect(0, 0, width, height);
    paint(ctx, stars, lines, pointer);
  };
  function clearGlow() {
    if (!pointer) return;
    pointer = null;
    if (frame !== undefined) cancelAnimationFrame(frame);
    repaint();
  }
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  document.addEventListener(
    "pointermove",
    (event) => {
      if (
        !stars ||
        !homeState.visible ||
        !motion.matches ||
        event.pointerType === "touch"
      )
        return;
      const box = canvas.getBoundingClientRect();
      pointer = { x: event.clientX - box.left, y: event.clientY - box.top };
      frame ??= requestAnimationFrame(repaint);
    },
    { signal },
  );
  document.addEventListener("pointerleave", clearGlow, { signal });
  window.addEventListener("blur", clearGlow, { signal });
  motion.addEventListener("change", clearGlow, { signal });
  const refresh = () => {
    theme();
    if (frame !== undefined) cancelAnimationFrame(frame);
    pointer = null;
    project(stars, width, height, 0, true);
    repaint();
  };
  const layout = (w: number, h: number) => {
    if (!w || !h) return;
    width = w;
    height = h;
    const scale = devicePixelRatio;
    if (
      stars &&
      canvas.width === Math.floor(width * scale) &&
      canvas.height === Math.floor(height * scale)
    ) {
      refresh();
      return;
    }
    canvas.width = width * scale;
    canvas.height = height * scale;
    ctx.scale(scale, scale);
    stars = [];
    lines = [];
    const compact = width < 700;
    const tight = width < 1200 && (!compact || height < 810);
    const positions = tight
      ? [
          [0.15, 0.17],
          [0.85, 0.17],
          [0.105, 0.32],
          [0.895, 0.32],
        ]
      : compact
        ? [
            [0.16, 0.135],
            [0.83, 0.15],
            [0.13, 0.78],
            [0.86, 0.78],
          ]
        : [
            [0.14, 0.25],
            [0.86, 0.25],
            [0.1, 0.76],
            [0.9, 0.76],
          ];
    targets.stars.forEach((group, i) => {
      const [cx, cy] = positions[i];
      const size = Math.min(
        width * (tight ? 0.08 : compact ? 0.115 : i < 2 ? 0.1 : 0.075),
        height * 0.12,
      );
      const projected = group.map((point) => ({
        ...point,
        size: 0,
        left: cx * width + point.x * size,
        top: cy * height + point.y * size,
        inverseDepth: [0.09, 0.16, 0.13, 0.07][i],
        stagger: [0, 0.65, 1, 0.3][i],
        radius: (compact ? 1.3 : 1.8) + (3.5 - point.mag) * 0.32,
      }));
      stars.push(...projected);
      for (const path of figures[i].paths)
        lines.push(path.map((index) => projected[index]));
    });
    for (let i = 0; i < (width * height) / 2100; i++) {
      const depth = Math.random();
      stars.push({
        x: 0,
        y: 0,
        size: 0,
        stagger: Math.random(),
        inverseDepth: 0.025 + 0.32 * depth ** 3,
        left: Math.random() * width,
        top: Math.random() * height,
        phase: Math.random() * 2 * Math.PI,
        radius: 0.35 + depth * 0.65,
      });
    }
    refresh();
  };
  const size = new ResizeObserver(([{ contentRect }]) => {
    targets.hide();
    layout(contentRect.width, contentRect.height);
  });
  size.observe(canvas);
  const themeChanges = new MutationObserver(() => {
    if (stars) refresh();
  });
  themeChanges.observe(document.body, {
    attributes: true,
    attributeFilter: ["class"],
  });
  let flight: HTMLCanvasElement | undefined,
    viewportWidth: number,
    viewportHeight: number;
  function navigateSky(entering: boolean, returning: boolean) {
    targets.hide();
    clearGlow();
    flight?.remove();
    if (!motion.matches || (!entering && !returning)) return;
    if (entering) {
      viewportWidth = innerWidth;
      viewportHeight = innerHeight;
    }
    if (
      returning &&
      (!stars || viewportWidth !== innerWidth || viewportHeight !== innerHeight)
    )
      layout(innerWidth, innerHeight);
    if (!stars) return;
    const layer = document.createElement("canvas");
    const pen = layer.getContext("2d");
    if (!pen) return;
    flight = layer;
    layer.className = "star-flight";
    layer.classList.toggle("returning", returning);
    layer.setAttribute("aria-hidden", "true");
    layer.width = canvas.width;
    layer.height = canvas.height;
    document.body.append(layer);
    const animation = travelAnimation(layer);
    if (!animation) {
      layer.remove();
      return;
    }
    if (returning) animation.effect!.updateTiming({ fill: "forwards" });
    const field = stars;
    const paths = lines;
    const w = width,
      h = height;
    pen.scale(devicePixelRatio, devicePixelRatio);
    const fly = () => {
      const t = animation.effect!.getComputedTiming().progress;
      if (!layer.isConnected || t == null || !motion.matches) {
        layer.remove();
        return;
      }
      pen.clearRect(0, 0, w, h);
      project(field, w, h, t);
      paint(pen, field, paths);
      if (animation.playState !== "finished") requestAnimationFrame(fly);
    };
    fly();
    return animation.finished.then(
      () => {
        if (!returning) return layer.remove();
        fly();
        return () => {
          if (!layer.isConnected || !motion.matches) return layer.remove();
          const fade = layer.animate([{ opacity: 1 }, { opacity: 0 }], {
            duration: animation.effect!.getTiming().duration,
            easing: "ease-out",
            fill: "forwards",
          });
          fade.finished.then(
            () => layer.remove(),
            () => layer.remove(),
          );
        };
      },
      () => layer.remove(),
    );
  }
  return {
    navigateSky,
    destroy() {
      lifecycle.abort();
      size.disconnect();
      themeChanges.disconnect();
      if (frame !== undefined) cancelAnimationFrame(frame);
      flight?.remove();
      shader?.dispose();
    },
  };
}
