import type { Translate } from "./panel-search.ts";

// Measure rendered lines so wrapping follows the drawer width and font.
export function previewText(
  text: HTMLElement,
  t: Translate,
  host: HTMLElement,
  expanded: Set<string>,
  key: string,
) {
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "read-more";
  host.append(toggle);
  function update() {
    const open = expanded.has(key);
    toggle.textContent = t(open ? "Show less" : "Read more");
    toggle.setAttribute("aria-expanded", String(open));
    host.classList.toggle("reading", open);
    toggle.hidden = !open && !text.classList.contains("has-overflow");
  }
  update();
  toggle.onclick = () => {
    if (expanded.has(key)) expanded.delete(key);
    else expanded.add(key);
    update();
  };
  const observer = new ResizeObserver(() => {
    if (!text.clientWidth || expanded.has(key)) return;
    text.style.removeProperty("--link-space");
    const limit = parseFloat(getComputedStyle(text).maxHeight);
    toggle.hidden =
      !Number.isFinite(limit) || text.scrollHeight <= Math.ceil(limit);
    text.classList.toggle("has-overflow", !toggle.hidden);
    if (!toggle.hidden)
      text.style.setProperty(
        "--link-space",
        toggle.getBoundingClientRect().width + "px",
      );
  });
  observer.observe(text);
  return () => {
    observer.disconnect();
    toggle.remove();
  };
}
