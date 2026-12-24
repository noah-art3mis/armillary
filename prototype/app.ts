import { flushSync, mount, unmount } from "svelte";
import Reader from "./Reader.svelte";
import References from "./References.svelte";
import Relationships from "./Relationships.svelte";
import { element as $ } from "../web/elements.ts";

import { mountMethodology } from "./methodology.ts";
import { standalone } from "./mount.ts";
import { nodePreview } from "./preview.ts";
import { installDrawers } from "./drawers.ts";
import { caseGraph, relationships } from "./connections.ts";
import { graph } from "./graph.ts";
import { records, returnSteps } from "./session.ts";
import { report, stopChrome } from "./workbench.ts";
import { installImport } from "../replay/import.ts";

const method = mountMethodology();
const lifecycle = new AbortController();
const { signal } = lifecycle;
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const canvas = graph(
  document.querySelector<HTMLElement>(".map")!,
  inspect,
  dismiss,
);
let active = "main",
  frame: number;
const detail = $("detail");

function follow(id: string) {
  drawers.reveal(id);
  inspect(id);
}
const references = [
  mount(References, {
    target: $("verification"),
    props: { ids: ["city", "police"], select: follow },
  }),
  mount(References, {
    target: $("trail"),
    props: { ids: ["article", "video"], select: follow },
  }),
];
const reader = mount(Reader, { target: $("inspector") });
const drawers = installDrawers(follow);
const dialog = $<HTMLDialogElement>("relations");
const download = URL.createObjectURL(
  new Blob([JSON.stringify(caseGraph, null, 2)], {
    type: "application/ld+json",
  }),
);
$<HTMLAnchorElement>("download").href = download;
$("close-relations").onclick = () => dialog.close();
$("connections").onclick = () => {
  const { name, sections } = relationships(active);
  $("relations-title").textContent = "Connections · " + name;
  const list = $("relationships");
  list.replaceChildren();
  const view = mount(Relationships, {
    target: list,
    props: {
      id: active,
      sections,
      select(id: string) {
        dialog.close();
        follow(id);
      },
    },
  });
  dialog.addEventListener("close", () => void unmount(view), { once: true });
  dialog.showModal();
};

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
  flushSync(() => reader.show(id));
  detail.hidden = false;
  detail.scrollTop = 0;
}
function dismiss() {
  clearHover();
  if (detail.contains(document.activeElement)) $("node-" + active).focus();
  detail.hidden = true;
}
$("dismiss").onclick = dismiss;
document.addEventListener(
  "keydown",
  (event) => {
    if (document.body.hasAttribute("data-offline")) return;
    if (
      event.key === "Escape" &&
      !document.querySelector(":modal, :popover-open")
    ) {
      if (!drawers.escape(detail.hidden)) dismiss();
    }
  },
  { signal },
);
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
motion.addEventListener(
  "change",
  () => {
    if (motion.matches && !$("skip").hidden) finish();
  },
  { signal },
);

function read() {
  const methodology = location.hash === "#methodology";
  const example = location.hash === "#springfield";
  const custom = location.hash === $("custom-source").dataset.route;
  if (location.hash.startsWith("#source") && !custom)
    history.replaceState(null, "", "#start");
  $("menu").hidePopover();
  $<HTMLDialogElement>("source-dialog").close();
  clearHover();
  method.showMethodology(methodology);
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
window.addEventListener("hashchange", read, { signal });
select("main");
read();

installImport(async (data) => {
  const { showReplay } = await import("../replay/mount.ts");
  const logo =
    $<HTMLSelectElement>("logo").value === "Horizon" ? "Horizon" : "Original";
  lifecycle.abort();
  stop();
  clearHover();
  method.destroy();
  stopChrome();
  canvas.destroy();
  drawers.destroy();
  for (const component of [...references, reader]) await unmount(component);
  URL.revokeObjectURL(download);
  await unmount(standalone);
  document.body.dataset.offline = "";
  showReplay(data, logo);
});
