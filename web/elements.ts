export function element<T extends HTMLElement = HTMLElement>(id: string) {
  const el = document.getElementById(id);
  if (!el) throw new Error("Missing #" + id);
  return el as T;
}
export const node = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = "",
) => {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
};
export function button(title: string, run: () => void) {
  const b = node("button", title);
  b.type = "button";
  b.className = "control compact";
  b.onclick = run;
  return b;
}
export function externalLink(title: string, url: string) {
  const link = node("a", title);
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}
