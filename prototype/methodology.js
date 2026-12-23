import { graph } from "./graph.js";
import horizon from "./assets/horizon.svg";

const page = document.getElementById("methodology");
const topic = page.querySelector("select");
const reader = page.querySelector("#method-reader");
const map = page.querySelector(".map");
const source = page.querySelector("template").content;
page.querySelector("h1").textContent = source.querySelector("h1").textContent;
const workbench = document.getElementById("workbench");
for (const name of ["Pyramid", "Constellation"]) {
  const button = workbench
    .querySelector('[data-layout="' + name + '"]')
    .cloneNode(true);
  page.querySelector(".method-switch").append(button);
}
for (const name of [
  "zoom-out",
  "pan-mode",
  "zoom-in",
  "center-map",
  "minimap",
]) {
  const control = workbench
    .querySelector('[data-camera="' + name + '"]')
    .cloneNode(true);
  control.removeAttribute("id");
  page.querySelector(".method-camera").append(control);
}

// Each section groups ideas. Each list item describes how one reference
// relates to the idea directly above it in docs/methodology.md.
const records = {};
function add(label, kind, parent, icon, detail, href) {
  const id = "method-" + Object.keys(records).length;
  records[id] = {
    label,
    summary: label,
    kind,
    parent,
    detail,
    href,
    code: "",
    date: "",
    place: "",
    icon: () => icon,
  };
  return id;
}
const root = add("Armillary", "Methodology", undefined, horizon);
topic.add(new Option("All topics", root));
let section, idea;
for (const el of source.children) {
  if (el.tagName === "H2") {
    section = add(el.textContent, "Question", root, "?");
    topic.add(new Option(el.textContent, section));
  } else if (el.tagName === "H3") {
    idea = add(
      el.textContent,
      "Idea",
      section,
      "◆",
      el.nextElementSibling.textContent,
    );
  } else if (el.tagName === "UL") {
    for (const entry of el.children) {
      const link = entry.querySelector("a");
      link.remove();
      add(
        link.textContent,
        link.title,
        idea,
        "✦",
        entry.textContent.trim(),
        link.href,
      );
    }
  }
}
const children = (id) =>
  Object.keys(records).filter((key) => records[key].parent === id);
let canvas;
function inspect(id) {
  const item = records[id];
  canvas.select(id);
  const kind = document.createElement("small");
  kind.textContent = item.kind;
  const title = document.createElement("h2");
  title.tabIndex = -1;
  title.textContent = item.label;
  reader.replaceChildren(kind, title);
  if (item.detail) {
    const p = document.createElement("p");
    p.textContent = item.detail;
    reader.append(p);
  }
  if (item.href) {
    const link = document.createElement("a");
    link.href = item.href;
    link.target = "_blank";
    link.rel = "noreferrer";
    link.textContent = "Open " + item.label + " ↗";
    reader.append(link);
  }
  for (const key of [item.parent, ...children(id)].filter(Boolean)) {
    const related = records[key];
    const button = document.createElement("button");
    button.textContent = (key === item.parent ? "↑ " : "") + related.label;
    button.onclick = () => {
      if (key === root || related.kind === "Question") {
        topic.value = key;
        draw();
      } else inspect(key);
      reader.querySelector("h2").focus({ preventScroll: true });
    };
    reader.append(button);
  }
}
function draw() {
  canvas?.destroy();
  const active = topic.value;
  const visible = {};
  function visit(id, parent, thread) {
    visible[id] = { ...records[id], parent, thread };
    for (const child of children(id)) visit(child, id, thread ?? child);
  }
  visit(active);
  canvas = graph(map, inspect, () => inspect(active), visible);
  inspect(active);
}
const ideas = document.createElement("optgroup");
ideas.label = "Ideas";
for (const [id, item] of Object.entries(records))
  if (item.kind === "Idea") ideas.append(new Option(item.label, id));
topic.append(ideas);
// A single branch keeps paper labels readable on a phone.
topic.value = matchMedia("(max-width: 850px)").matches
  ? ideas.firstElementChild.value
  : topic.options[1].value;
topic.onchange = draw;
const heading = page.querySelector(".method-heading");
const body = page.querySelector(".method-body");
function sync() {
  if (page.hidden) {
    canvas?.destroy();
    canvas = null;
    heading.remove();
    body.remove();
  } else if (!canvas) {
    page.append(heading, body);
    draw();
  }
}
new MutationObserver(sync).observe(page, {
  attributes: true,
  attributeFilter: ["hidden"],
});
sync();
