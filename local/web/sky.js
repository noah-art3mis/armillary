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

  function draw(time) {
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = accent;
    const t = time * 0.000045;
    for (const star of stars) {
      star.x = star.left + Math.sin(t + star.phase) * 14;
      star.y = star.top + Math.cos(t + star.phase) * 9;
    }
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 0.9;
    for (const line of lines) {
      ctx.beginPath();
      for (const { x, y } of line) ctx.lineTo(x, y);
      ctx.stroke();
    }
    for (const { x, y, radius, gold, phase } of stars) {
      const light = pointer
        ? Math.max(0, 1 - Math.hypot(pointer.x - x, pointer.y - y) / 150)
        : 0;
      ctx.globalAlpha =
        radius > 1 ? 0.94 : 0.5 + 0.18 * Math.sin(t * 9 + phase) + light * 0.3;
      ctx.fillStyle = gold ? "#ffcf77" : radius > 1 ? accent : "#f4f6ff";
      const r = radius * (1 + light * 0.45);
      ctx.beginPath();
      if (gold) {
        ctx.moveTo(x, y - r * 4);
        ctx.quadraticCurveTo(x, y, x + 3 * r, y);
        ctx.quadraticCurveTo(x, y, x, y + 4 * r);
        ctx.quadraticCurveTo(x, y, x - 3 * r, y);
        ctx.quadraticCurveTo(x, y, x, y - 4 * r);
      } else ctx.arc(x, y, r, 0, 2 * Math.PI);
      ctx.fill();
    }
    if (motion.matches) frame = requestAnimationFrame(draw);
  }

  function refresh() {
    cancelAnimationFrame(frame);
    pointer = undefined;
    if (width && height && !document.hidden)
      draw(motion.matches ? performance.now() : 0);
  }
  new ResizeObserver(([{ contentRect }]) => {
    width = contentRect.width;
    height = contentRect.height;
    if (width && height) {
      const scale = devicePixelRatio;
      canvas.width = width * scale;
      canvas.height = height * scale;
      ctx.scale(scale, scale);
      stars = [];
      lines = [];
      const compact = width < 700;
      const size = Math.min(width / 1300, height / 780);
      // Each figure moves as a unit. The fainter stars stay independent.
      function figure(cx, cy, points, paths) {
        const phase = cx * 7 + cy * 4;
        const group = points.map(([x, y, gold]) => ({
          left: width * cx + x * size,
          top: height * cy + y * size,
          phase,
          gold,
          radius: compact ? 1.25 : 2,
        }));
        stars.push(...group);
        for (const path of paths) lines.push(path.map((i) => group[i]));
      }
      // Cassiopeia, the Dipper, the Southern Cross and Orion.
      figure(
        0.14,
        compact ? 0.14 : 0.27,
        [
          [-130, -38],
          [-77, 38, 1],
          [-5, -20],
          [39, 28],
          [111, -63],
        ],
        [[0, 1, 2, 3, 4]],
      );
      figure(
        0.86,
        compact ? 0.13 : 0.26,
        [
          [-152, -58],
          [-96, -72],
          [-42, -46],
          [-8, 1, 1],
          [96, -8],
          [75, 63],
          [2, 62],
        ],
        [[0, 1, 2, 3, 4, 5, 6, 3]],
      );
      figure(
        0.11,
        0.77,
        [
          [24, -98],
          [-28, 91, 1],
          [-55, -38],
          [66, -4],
        ],
        [
          [0, 1],
          [2, 3],
        ],
      );
      figure(
        0.89,
        0.76,
        [
          [-62, -103, 1],
          [53, -86],
          [-19, 0],
          [0, -8],
          [20, -16],
          [-48, 98],
          [72, 74],
        ],
        [
          [0, 2, 3, 4, 1],
          [5, 2],
          [4, 6],
        ],
      );
      for (let i = 0; i < (width * height) / 4200; i++) {
        stars.push({
          left: Math.random() * width,
          top: Math.random() * height,
          phase: Math.random() * 2 * Math.PI,
          radius: 0.35 + Math.random() * 0.65,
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
    const start = performance.now();
    const field = stars;
    const w = width,
      h = height;
    pen.scale(devicePixelRatio, devicePixelRatio);
    pen.translate(w / 2, h / 2);
    pen.lineCap = "round";
    function fly(now) {
      const t = (now - start) / 850;
      if (!layer.isConnected || t >= 1 || !motion.matches) {
        layer.remove();
        return;
      }
      layer.style.opacity = 1 - t ** 3;
      pen.clearRect(-w / 2, -h / 2, w, h);
      for (const star of field) {
        const dx = star.x - w / 2,
          dy = star.y - h / 2;
        const speed = 1 + star.phase;
        const front = 1 + speed * t ** 3;
        const tail = 1 + speed * t ** 3 * 0.66;
        pen.strokeStyle = star.gold
          ? "#ffcf77"
          : star.radius > 1
            ? accent
            : "#d8eaff";
        pen.lineWidth = star.radius * (1 + t);
        pen.beginPath();
        pen.moveTo(dx * tail, dy * tail);
        pen.lineTo(dx * front, dy * front);
        pen.stroke();
      }
      requestAnimationFrame(fly);
    }
    requestAnimationFrame(fly);
  };
}
