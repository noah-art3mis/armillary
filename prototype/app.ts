import { element as $ } from "../web/elements.ts";

import { showMethodology } from "./methodology.ts";
import { nodePreview } from "./preview.ts";
import { installDrawers } from "./drawers.ts";
import { installConnections } from "./connections.ts";
import { graph } from "./graph.ts";
import { installSources } from "./source.ts";
import { records, returnSteps } from "./session.ts";
import { report } from "./workbench.ts";
import { installImport } from "../replay/import.js";

const motion = matchMedia("(prefers-reduced-motion: reduce)");
const canvas = graph(
  document.querySelector<HTMLElement>(".map")!,
  inspect,
  dismiss,
);
let active = "main",
  frame: number;
const detail = $("detail");
function chip(id: string) {
  const el = document.createElement("button");
  el.className = "chip";
  el.textContent = records[id].code + " " + records[id].label;
  el.dataset.node = id;
  el.onclick = () => {
    drawers.reveal(id);
    inspect(id);
  };
  return el;
}
for (const id of ["city", "police"]) $("verification").append(chip(id));
for (const id of ["article", "video"]) $("trail").append(chip(id));

installConnections(() => active, chip);
const drawers = installDrawers(chip);
function select(id: string) {
  active = id;
  canvas.select(id);
  drawers.select(id);
}
const { clear: clearHover, bind } = nodePreview(detail, renderDetail);
bind(records);
function inspect(id: string) {
  clearHover();
  if (report.open) report.close();
  stop();
  select(id);
  delete detail.dataset.above;
  renderDetail(id);
  detail.scrollIntoView({ block: "nearest" });
  $("node-" + id).scrollIntoView({ block: "nearest" });
}
function renderDetail(id: string) {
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

  detail.hidden = false;
  detail.scrollTop = 0;
}
function dismiss() {
  clearHover();
  if (detail.contains(document.activeElement)) $("node-" + active).focus();
  detail.hidden = true;
}
$("dismiss").onclick = dismiss;
document.addEventListener("keydown", (event) => {
  if (document.body.hasAttribute("data-offline")) return;
  if (
    event.key === "Escape" &&
    !document.querySelector(":modal, :popover-open")
  ) {
    if (!drawers.escape(detail.hidden)) dismiss();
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
  function tick(now: number) {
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
  $<HTMLDialogElement>("source-dialog").close();
  clearHover();
  showMethodology(methodology);
  if (!methodology) {
    $("example").hidden = !example;
    $("custom-source").hidden = !custom;
    $("start").hidden = example || custom;
    $("new-case").hidden = !example && !custom;
    $("download").hidden = $("open-report").hidden = !example;
    document.querySelector<HTMLAnchorElement>("#methodology > a")!.hash =
      example ? "springfield" : custom ? location.hash : "start";
    if (!example) dismiss();
  }
  if (!example) {
    drawers.hideAll();
    stop();
    report.close();
    $<HTMLDialogElement>("relations").close();
    $<HTMLDetailsElement>("appearance").open = false;
  }

  $("workbench").hidden = methodology;
  document.title = methodology ? "Methodology · Armillary" : "Armillary";
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", read);
select("main");
read();

installImport(
  async (
    data: Parameters<typeof import("../replay/view.js").showArchive>[0],
  ) => {
    window.removeEventListener("hashchange", read);
    canvas.destroy();
    drawers.destroy();
    document.body.dataset.offline = "";
    const { showArchive } = await import("../replay/view.js");
    showArchive(data);
  },
);
