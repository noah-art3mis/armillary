import { figures, chart } from "./constellations.js";
import { showTooltip } from "./costs.js";
import {
  ShaderMount,
  meshGradientFragmentShader,
  getShaderColorFromString,
} from "@paper-design/shaders";

function paper(element, colors) {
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
  const tip = document.getElementById("star-tip");
  const layer = document.getElementById("star-targets");
  const stars = [];
  let active;
  function hide() {
    active = undefined;
    tip.hidePopover();
  }
  for (const figure of figures) {
    const group = chart(figure).map((point) => {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-label", point.name);
      button.setAttribute("aria-describedby", tip.id);
      layer.append(button);
      function show() {
        if (active === button) return;
        active = button;
        tip.querySelector("strong").textContent = point.name;
        tip.querySelector("span").textContent = figure.name;
        tip.querySelector("output").textContent = point.mag.toLocaleString(
          document.documentElement.lang,
        );
        tip.querySelector("small").textContent = "HIP " + point.hip;
        showTooltip(button, tip);
      }
      function nearest(e) {
        // Adjacent belt stars share part of their touch targets on phones.
        let best = Infinity,
          reveal = show;
        for (const star of group) {
          const r = star.button.getBoundingClientRect();
          const distance = Math.hypot(
            e.clientX - r.left - r.width / 2,
            e.clientY - r.top - r.height / 2,
          );
          if (distance < best) {
            best = distance;
            reveal = star.show;
          }
        }
        reveal();
      }
      button.onpointerenter = button.onpointermove = (e) => {
        if (e.pointerType !== "touch") nearest(e);
      };
      button.onpointerleave = (e) => {
        if (e.pointerType !== "touch") hide();
      };
      button.onfocus = show;
      button.onclick = (e) => (e.detail ? nearest(e) : show());
      button.onblur = hide;
      return { ...point, button, show, gold: point.hip === figure.gold };
    });
    stars.push(group);
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") hide();
  });
  document.addEventListener("pointerdown", (e) => {
    if (e.target !== active) hide();
  });
  window.addEventListener("scroll", hide);
  return { stars, hide, paused: () => !!active };
}

// CSS runs the same timeline backwards on return, including the fade.
function travelAnimation(element) {
  return element.getAnimations().find((a) => a.animationName === "sky-travel");
}

// A figure shares one depth so the projected stars keep their relative spacing.
export function perspective(inverseDepth, travel) {
  return 1 / (1 - inverseDepth * travel);
}

export function project(field, width, height, time, progress, targets) {
  const cx = width / 2,
    cy = height / 2;
  for (const star of field) {
    if (star.button && targets?.paused()) continue;
    // Reversing progress also reverses the order in which the layers move.
    const u = Math.min(1, Math.max(0, (progress - 0.12 * star.stagger) / 0.88));
    const travel = u * u * (3 - 2 * u);
    const scale = perspective(star.inverseDepth, travel);
    const phase = time * (0.9 + 0.2 * star.stagger) + star.phase;
    const angle =
      0.005 * Math.sin(phase) + travel * (0.018 + star.inverseDepth * 0.09);
    const cos = Math.cos(angle),
      sin = Math.sin(angle);
    const dx =
      star.left -
      cx +
      Math.sin(phase) * 14 +
      travel * star.inverseDepth * width * 0.14;
    const dy = star.top - cy + Math.cos(phase) * 9;
    star.x = cx + (dx * cos - dy * sin) * scale;
    star.y = cy + (dx * sin + dy * cos) * scale;
    star.size = star.radius * scale;
    if (star.button && targets)
      star.button.style.transform =
        "translate(" + star.x + "px," + star.y + "px)";
  }
}

export function homeSky(canvas, motion) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const backdrop = document.getElementById("mesh");
  let width, height, stars, lines, frame, accent, shader, pointer;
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
  let returning;
  let drift = 0,
    lastFrame;
  function draw(time) {
    ctx.clearRect(0, 0, width, height);
    const travel = returning?.effect.getComputedTiming().progress;
    if (travel == null && lastFrame != null && motion.matches)
      drift += (time - lastFrame) * 0.000045;
    lastFrame = time;
    const t = motion.matches ? drift : 0;
    project(stars, width, height, t, travel ?? 0, targets);
    paint(ctx, stars, lines, t);
    if (motion.matches) frame = requestAnimationFrame(draw);
  }

  function paint(pen, field, paths, t) {
    pen.strokeStyle = accent;
    pen.globalAlpha = 0.49;
    pen.lineWidth = 0.9;
    for (const line of paths) {
      pen.beginPath();
      for (const { x, y } of line) pen.lineTo(x, y);
      pen.stroke();
    }
    for (const { x, y, size, gold, phase, button } of field) {
      const light = pointer
        ? Math.max(0, 1 - Math.hypot(pointer.x - x, pointer.y - y) / 150)
        : 0;
      pen.globalAlpha = button
        ? 1
        : 0.65 + 0.14 * Math.sin(t * 9 + phase) + light * 0.2;
      pen.fillStyle = gold ? "#ffda91" : button ? accent : "#f4f6ff";
      const r = size * (1 + light * 0.45);
      pen.beginPath();
      if (gold) {
        pen.moveTo(x, y - r * 4);
        pen.quadraticCurveTo(x, y, x + 3 * r, y);
        pen.quadraticCurveTo(x, y, x, y + 4 * r);
        pen.quadraticCurveTo(x, y, x - 3 * r, y);
        pen.quadraticCurveTo(x, y, x, y - 4 * r);
      } else pen.arc(x, y, r, 0, 2 * Math.PI);
      pen.fill();
    }
  }
  function refresh() {
    cancelAnimationFrame(frame);
    lastFrame = undefined;
    pointer = undefined;
    if (width && height && !document.hidden)
      draw(motion.matches ? performance.now() : 0);
  }
  new ResizeObserver(([{ contentRect }]) => {
    targets.hide();
    if (!width && contentRect.width)
      returning = travelAnimation(canvas.closest("#home"));
    width = contentRect.width;
    height = contentRect.height;
    if (width && height) {
      const scale = devicePixelRatio;
      if (
        stars &&
        canvas.width === Math.floor(width * scale) &&
        canvas.height === Math.floor(height * scale)
      ) {
        theme();
        refresh();
        return;
      }
      canvas.width = width * scale;
      canvas.height = height * scale;
      ctx.scale(scale, scale);
      stars = [];
      lines = [];
      const compact = width < 700;
      const positions = compact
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
          width * (compact ? 0.115 : i < 2 ? 0.1 : 0.075),
          height * 0.12,
        );
        const projected = group.map((point) => ({
          ...point,
          left: cx * width + point.x * size,
          top: cy * height + point.y * size,
          inverseDepth: [0.09, 0.16, 0.13, 0.07][i],
          stagger: [0, 0.65, 1, 0.3][i],
          phase: cx * 7 + cy * 4,
          radius: (compact ? 1.3 : 1.8) + (3.5 - point.mag) * 0.32,
        }));
        stars.push(...projected);
        for (const path of figures[i].paths)
          lines.push(path.map((index) => projected[index]));
      });
      for (let i = 0; i < (width * height) / 4200; i++) {
        const depth = Math.random();
        stars.push({
          stagger: Math.random(),
          inverseDepth: 0.025 + 0.32 * depth ** 3,
          left: Math.random() * width,
          top: Math.random() * height,
          phase: Math.random() * 2 * Math.PI,
          radius: 0.35 + depth * 0.65,
        });
      }
      theme();
    }
    refresh();
  }).observe(canvas);
  new MutationObserver(() => {
    if (width && height) {
      theme();
      refresh();
    }
  }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  document.addEventListener("pointermove", (e) => {
    if (!motion.matches || !width || !height) return;
    const rect = canvas.getBoundingClientRect();
    pointer = { x: e.clientX - rect.left, y: e.clientY - rect.top };
  });
  document.addEventListener("pointerleave", () => {
    pointer = undefined;
  });
  document.addEventListener("visibilitychange", refresh);
  motion.addEventListener("change", refresh);
  let flight;
  return function navigateSky(entering) {
    targets.hide();
    flight?.remove();
    if (!entering || !motion.matches || !width || !height) return;
    const layer = document.createElement("canvas");
    const pen = layer.getContext("2d");
    if (!pen) return;
    flight = layer;
    layer.className = "star-flight";
    layer.setAttribute("aria-hidden", "true");
    layer.width = canvas.width;
    layer.height = canvas.height;
    document.body.append(layer);
    const animation = travelAnimation(layer);
    const time = drift;
    const field = stars;
    const paths = lines;
    const w = width,
      h = height;
    pen.scale(devicePixelRatio, devicePixelRatio);
    function fly() {
      const t = animation?.effect.getComputedTiming().progress;
      if (!layer.isConnected || t == null || !motion.matches) {
        layer.remove();
        return;
      }
      pen.clearRect(0, 0, w, h);
      project(field, w, h, time, t);
      paint(pen, field, paths, time);
      requestAnimationFrame(fly);
    }
    requestAnimationFrame(fly);
  };
}
