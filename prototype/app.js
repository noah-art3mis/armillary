import { installConnections } from "./connections.js";
import { graph } from "./graph.js";
import { installSources } from "./source.js";
import { records, returnSteps } from "./session.js";
import {
  sidebar,
  compact,
  showNotes,
  report,
  notesToggle,
} from "./workbench.js";
const $ = (id) => document.getElementById(id);
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const canvas = graph(document.querySelector(".map"), inspect, dismiss);
let active = "main",
  frame;
const detail = $("detail");
function chip(id) {
  const el = document.createElement("button");
  el.className = "chip";
  el.textContent = records[id].code + " " + records[id].label;
  el.dataset.node = id;
  el.onclick = () => {
    if (compact.matches && sidebar.contains(el)) {
      showNotes(false);
      $("node-" + id).focus({ preventScroll: true });
    }
    inspect(id);
  };
  return el;
}
for (const id of ["city", "police"]) $("verification").append(chip(id));
for (const id of ["article", "video"]) $("trail").append(chip(id));

installConnections(() => active);
const entries = new Map();
for (const [id, item] of Object.entries(records)) {
  const line = document.createElement("p");
  line.className = "entry";
  line.append(chip(id), document.createTextNode(" · " + item.note));
  entries.set(id, line);
  $("conversation").append(line);
}
function select(id) {
  active = id;
  canvas.select(id);
  for (const [key, line] of entries)
    line.classList.toggle("selected", key === id);
}
let hoverTimer,
  hovering = false;
function clearHover() {
  clearTimeout(hoverTimer);
  if (hovering) detail.hidden = true;
  hovering = false;
}
for (const id of Object.keys(records)) {
  const node = $("node-" + id);
  node.onpointerenter = (event) => {
    if (
      event.pointerType === "touch" ||
      event.buttons ||
      !detail.hidden ||
      !$("skip").hidden
    )
      return;
    hoverTimer = setTimeout(() => {
      hovering = true;
      detail.dataset.above = node.dataset.below === "false";
      renderDetail(id);
    }, 550);
  };
  node.onpointerleave = clearHover;
  node.addEventListener("pointerdown", clearHover);
}
function inspect(id) {
  clearHover();
  if (report.open) report.close();
  stop();
  select(id);
  delete detail.dataset.above;
  renderDetail(id);
  detail.scrollIntoView({ block: "nearest" });
  $("node-" + id).scrollIntoView({ block: "nearest" });
}
function renderDetail(id) {
  detail.inert = hovering;
  const item = records[id];
  const title = document.createElement("code");
  title.id = "detail-title";
  title.textContent = [item.code, item.label, item.date, item.place].join(
    " · ",
  );
  const text = document.createElement("blockquote");
  text.textContent = item.detail;
  const inspector = $("inspector");
  inspector.replaceChildren(title, text, item.note);
  if (item.url) {
    const link = document.createElement("a");
    link.href = item.url;
    link.textContent = "Read the source ↗";
    link.target = "_blank";
    link.rel = "noreferrer";
    inspector.append(" ", link);
  }
  if (item.cites) inspector.append(" ", chip(item.cites));
  $("reference-status").textContent = "";
  detail.hidden = false;
  detail.scrollTop = 0;
}
$("copy-id").onclick = async () => {
  const item = records[active];
  try {
    await navigator.clipboard.writeText(
      [
        "Springfield · " + item.code + " · " + item.label,
        item.detail,
        item.date + " · " + item.place,
        item.url,
      ]
        .filter(Boolean)
        .join("\n"),
    );
    $("reference-status").textContent = "Copied";
  } catch {
    $("reference-status").textContent =
      "Couldn’t copy. Select the text manually.";
  }
};
function dismiss() {
  clearHover();
  if (detail.contains(document.activeElement)) $("node-" + active).focus();
  detail.hidden = true;
}
$("dismiss").onclick = dismiss;
document.addEventListener("keydown", (event) => {
  if (
    event.key === "Escape" &&
    !document.querySelector(":modal, :popover-open")
  ) {
    if (
      !sidebar.hidden &&
      (compact.matches ||
        sidebar.contains(document.activeElement) ||
        detail.hidden)
    )
      showNotes(false, true);
    else dismiss();
  }
});
const layers = returnSteps();
function stop() {
  cancelAnimationFrame(frame);
  if (!$("skip").hidden) canvas.fill([]);
  $("skip").hidden = true;
  $("trace").hidden = false;
}
function finish() {
  stop();
  canvas.fill(layers.flat());
  select("main");
}
$("trace").onclick = () => {
  dismiss();
  canvas.recenter();
  if (motion.matches) return finish();
  $("skip").hidden = false;
  $("trace").hidden = true;
  const duration = 850;
  const start = performance.now();
  function tick(now) {
    const position = Math.max(0, now - start) / duration;
    const step = Math.floor(position);
    if (step >= layers.length) return finish();
    canvas.fill(layers.slice(0, step).flat(), layers[step], position - step);
    frame = requestAnimationFrame(tick);
  }
  tick(start);
};
$("skip").onclick = finish;
motion.addEventListener("change", () => {
  if (motion.matches && !$("skip").hidden) finish();
});
installSources();
function read() {
  const methodology = location.hash === "#methodology";
  const example = location.hash === "#springfield";
  const custom = location.hash === $("custom-source").dataset.route;
  if (location.hash.startsWith("#source") && !custom)
    history.replaceState(null, "", "#start");
  $("menu").hidePopover();
  $("source-dialog").close();
  if (!methodology) {
    $("example").hidden = !example;
    $("custom-source").hidden = !custom;
    $("start").hidden = example || custom;
    $("new-case").hidden = !example && !custom;
    $("download").hidden = $("open-report").hidden = !example;
    document.querySelector("#methodology > a").hash = example
      ? "springfield"
      : custom
        ? location.hash
        : "start";
    if (!example) dismiss();
  }
  if (!example) {
    showNotes(false);
    stop();
    report.close();
    $("relations").close();
    $("appearance").open = false;
  }
  $("methodology").hidden = !methodology;
  $("workbench").hidden = methodology;
  document.title = methodology ? "Methodology · Armillary" : "Armillary";
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", read);
select("main");
read();
