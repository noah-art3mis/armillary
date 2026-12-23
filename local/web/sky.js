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
  let width, height, stars, frame, accent, shader, pointer;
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
    const reach = width < 700 ? 126 : 194;
    ctx.strokeStyle = accent;
    for (const star of stars) {
      const t = star.phase + time * star.speed;
      star.x = star.left + Math.cos(t) * 38;
      star.y = star.top + Math.sin(t * 1.3) * 32;
      star.light = pointer
        ? Math.max(
            0,
            1 - Math.hypot(pointer.x - star.x, pointer.y - star.y) / 180,
          )
        : 0;
    }
    stars.sort((a, b) => a.x - b.x);
    for (const [i, star] of stars.entries()) {
      const { x, y, light, gold, radius } = star;
      for (let j = i - 1; j >= 0; j--) {
        const other = stars[j];
        if (x - other.x >= reach) break;
        const distance = Math.hypot(other.x - x, other.y - y);
        if (distance >= reach) continue;
        ctx.globalAlpha =
          (1 - distance / reach) * (0.56 + 0.22 * (light + other.light));
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(other.x, other.y);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.82 + 0.18 * light;
      ctx.fillStyle = gold ? "#ffcf77" : accent;
      const r = radius * (1 + light);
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
      // Scatter one star per cell to avoid empty patches and crowded clusters.
      stars = [];
      const spacing = width < 700 ? 80 : 112;
      for (let y = 0; y < height; y += spacing) {
        for (let x = 0; x < width; x += spacing) {
          stars.push({
            left: x + Math.random() * spacing,
            top: y + Math.random() * spacing,
            phase: Math.random() * 2 * Math.PI,
            speed: 0.00014 + Math.random() * 0.00019,
            gold: stars.length % 11 === 3,
            radius: 1 + Math.random() * 1.4,
          });
        }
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
}
