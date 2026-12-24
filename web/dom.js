export const $ = (id) => document.getElementById(id);
export const node = (tag, text) => {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
};
export function button(title, run) {
  const b = node("button", title);
  b.type = "button";
  b.className = "control compact";
  b.onclick = run;
  return b;
}
export function externalLink(title, url) {
  const link = node("a", title);
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

export function disclosure(title) {
  const details = node("details");
  details.append(node("summary", title));
  return details;
}
