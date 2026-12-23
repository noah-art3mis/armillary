// Gradients run from child to parent. The verdict is a child of the claim,
// so its final leg (depth zero) runs in the opposite direction.
export function pulseOffset(now, levels, depth) {
  const spacing = (levels + 1) / 2;
  const distance = now / 920 - (levels - depth) - 0.5;
  const nearest = distance - spacing * Math.round(distance / spacing);
  return Math.max(-0.85, Math.min(0.85, nearest)) * (depth ? 1 : -1);
}

const color = "var(--assessment, var(--a))";
const resting = 0.86;
const stops = [
  [0, resting],
  [0.18, resting],
  [0.42, 1],
  [0.53, 1, `color-mix(in srgb, ${color} 64%, white)`],
  [0.59, 1],
  [0.74, resting],
  [1, resting],
];

export function pulse(links, records, toggle, motion, signal) {
  if (!links.some(({ target }) => records[target.id].kind === "Verdict"))
    return;
  const depths = new Map();
  function depth(id) {
    const { parent, kind } = records[id];
    if (!parent || kind === "Verdict") return 0;
    if (!depths.has(id)) depths.set(id, depth(parent) + 1);
    return depths.get(id);
  }
  let levels = 0;
  for (const { target, gradient, el } of links) {
    levels = Math.max(levels, depth(target.id));
    // Definitions live outside the path's CSS ancestry.
    if (el.dataset.assessment)
      gradient.dataset.assessment = el.dataset.assessment;
    gradient.replaceChildren();
    for (const [offset, opacity, shade = color] of stops) {
      const stop = document.createElementNS(gradient.namespaceURI, "stop");
      stop.setAttribute("offset", offset);
      stop.style.stopColor = shade;
      stop.style.stopOpacity = opacity;
      gradient.append(stop);
    }
  }

  let frame;
  function tick(now) {
    for (const { source, target, gradient } of links) {
      const amount = pulseOffset(now, levels, depths.get(target.id) ?? 0);
      const x = (source.x - target.x) * amount;
      const y = (source.y - target.y) * amount;
      gradient.setAttribute("gradientTransform", `translate(${x} ${y})`);
    }
    frame = requestAnimationFrame(tick);
  }
  function refresh() {
    cancelAnimationFrame(frame);
    const active = toggle.checked && !motion.matches;
    for (const { gradient, el } of links) {
      el.style.stroke = active ? `url(#${gradient.id})` : color;
      el.style.strokeOpacity = active ? "1" : String(resting);
      gradient.removeAttribute("gradientTransform");
    }
    if (active) frame = requestAnimationFrame(tick);
  }
  signal.addEventListener("abort", () => cancelAnimationFrame(frame));
  toggle.addEventListener("change", refresh, { signal });
  motion.addEventListener("change", refresh, { signal });
  refresh();
}
