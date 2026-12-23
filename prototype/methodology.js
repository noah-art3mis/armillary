import { graph } from "./graph.js";
import { bindPopover, hidePreview } from "./preview.js";
import { icon } from "../local/web/icons.js";
import horizon from "./assets/horizon.svg";

const page = document.getElementById("methodology");
const outline = page.querySelector("#method-outline");
const $ = (id) => document.getElementById(id);
const reader = $("inspector");
const panel = $("detail");
const dialog = $("relations");
const dismiss = $("dismiss"),
  connections = $("connections");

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
function add(label, kind, parent, glyph, detail, href) {
  const id = "method-" + Object.keys(records).length;
  records[id] = {
    label,
    summary: label,
    kind,
    parent,
    detail,
    href,
    code: String(Object.keys(records).length + 1).padStart(2, "0"),
    date: "",
    place: "",
    icon: () => glyph,
  };
  return id;
}
const root = add("Armillary", "Methodology", undefined, horizon);
let section, idea;
for (const el of source.children) {
  if (el.tagName === "H2") {
    section = add(el.textContent, "Question", root, icon("question"));
  } else if (el.tagName === "H3") {
    idea = add(
      el.textContent,
      "Idea",
      section,
      icon("finding"),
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
        icon("source"),
        entry.textContent.trim(),
        link.href,
      );
    }
  }
}
const children = (id) =>
  Object.keys(records).filter((key) => records[key].parent === id);
let canvas, selected, visible;
function text(tag, value) {
  const el = document.createElement(tag);
  el.textContent = value;
  return el;
}
let render = (body, item) => {
  const title = text("h3", item.label);
  body.replaceChildren(
    text("small", "#" + item.code + " · " + item.kind),
    title,
  );
  if (item.detail) body.append(text("p", item.detail));
  if (item.href) {
    const link = text("a", "Original ↗");
    link.href = item.href;
    link.target = "_blank";
    link.rel = "noreferrer";
    body.append(link);
  }
  return title;
};
export function useMethodInspector(renderer) {
  render = renderer;
}

function related(id) {
  return [records[id].parent, ...children(id)].filter(Boolean);
}
function chip(id) {
  const item = records[id];
  const button = text("button", item.label);
  button.className = "chip";
  button.dataset.node = id;
  button.dataset.number = item.code;
  button.insertAdjacentHTML("afterbegin", item.icon());
  button.onclick = () => {
    dialog.close();
    if (!visible[id]) {
      draw(id);
    }
    inspect(id);
  };
  return button;
}
function inspect(id) {
  hidePreview();
  selected = id;
  canvas.select(id);
  render(reader, records[id]).id = "detail-title";
  reader.append(...related(id).map(chip));
  reader.tabIndex = -1;
  panel.hidden = false;
  panel.scrollTop = 0;
  reader.focus({ preventScroll: true });
}
function close() {
  hidePreview();
  panel.hidden = true;
  const prior = selected;
  selected = null;
  canvas?.select(null);
  if (prior) $("node-" + prior)?.focus({ preventScroll: true });
}
function showConnections() {
  $("relations-title").textContent = records[selected].label;
  $("relationships").replaceChildren(
    ...related(selected).flatMap((key) => [
      text("small", records[key].kind),
      chip(key),
    ]),
  );
  dialog.showModal();
}
function escape(e) {
  if (
    e.key !== "Escape" ||
    document.querySelector(":modal") ||
    outline.matches(":popover-open")
  )
    return;
  e.stopImmediatePropagation();
  if ($("citation-preview").matches(":popover-open")) hidePreview();
  else close();
}
function draw(id = active) {
  active = id;
  for (const button of outline.querySelectorAll("button"))
    button.setAttribute("aria-current", String(button.value === active));
  close();
  canvas?.destroy();
  visible = {};
  function visit(id, parent, thread) {
    visible[id] = { ...records[id], parent, thread };
    for (const child of children(id)) visit(child, id, thread ?? child);
  }
  visit(active);
  canvas = graph(map, inspect, close, visible);
  for (const [id, item] of Object.entries(visible))
    bindPopover($("node-" + id), (body) => {
      if (canvas.captured) return;
      render(body, item);
      return page;
    });
}
const narrow = matchMedia("(max-width: 850px)");
const questions = children(root);
let active = narrow.matches ? children(questions[0])[0] : questions[0];
function topicButton(id) {
  const button = text("button", id === root ? "All topics" : records[id].label);
  button.className = "chip";
  button.value = id;
  button.onclick = () => {
    if (outline.matches(":popover-open")) outline.hidePopover();
    draw(id);
  };
  return button;
}
outline.append(topicButton(root));
for (const id of questions) {
  const group = document.createElement("section");
  const list = document.createElement("ul");
  for (const idea of children(id)) {
    const row = document.createElement("li");
    row.append(topicButton(idea));
    list.append(row);
  }
  group.append(topicButton(id), list);
  outline.append(group);
}
function positionOutline() {
  outline.popover = narrow.matches ? "auto" : null;
}
narrow.addEventListener("change", positionOutline);
positionOutline();
const heading = page.querySelector(".method-heading");
const body = page.querySelector(".method-body");
// Borrow the workbench's inspector for this route, preserving a pinned
// investigation and its event handlers across history navigation.
function mountPanel() {
  const home = panel.parentNode;
  const original = [...reader.childNodes];
  const oldClose = dismiss.onclick,
    oldConnections = connections.onclick;
  const hidden = panel.hidden,
    linked = connections.hidden;
  const expand = $("expand");
  const wasExpanded = expand?.hidden;
  if (expand) expand.hidden = true;
  map.parentNode.append(panel);
  connections.hidden = false;
  connections.onclick = showConnections;
  dismiss.onclick = () => {
    if ($("reading")?.open) $("reading").close();
    else close();
  };
  document.addEventListener("keydown", escape, true);
  return () => {
    document.removeEventListener("keydown", escape, true);
    hidePreview();
    dialog.close();
    if (expand) expand.hidden = wasExpanded;
    connections.hidden = linked;
    connections.onclick = oldConnections;
    dismiss.onclick = oldClose;
    reader.replaceChildren(...original);
    home.append(panel);
    panel.hidden = hidden;
  };
}
let unmount;
export function showMethodology(show) {
  page.hidden = !show;
  if (page.hidden) {
    if (outline.matches(":popover-open")) outline.hidePopover();
    unmount?.();
    unmount = undefined;
    canvas?.destroy();
    canvas = null;
    heading.remove();
    body.remove();
  } else if (!canvas) {
    page.append(heading, body);
    unmount = mountPanel();
    draw();
  }
}
showMethodology(false);
