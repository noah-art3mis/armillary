import { flushSync, mount, unmount } from "svelte";
import { showReplay } from "../replay/mount.ts";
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
const report = $<HTMLDialogElement>("report");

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
  if (standalone.setTracing(false)) canvas.fill([]);
}
function finish() {
  stop();
  canvas.fill(layers.flat());
  select("main");
}
standalone.configureTrace(() => {
  dismiss();
  canvas.recenter();
  if (motion.matches) return finish();
  standalone.setTracing(true);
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
}, finish);
motion.addEventListener(
  "change",
  () => {
    if (motion.matches && standalone.isTracing()) finish();
  },
  { signal },
);

function read() {
  const { methodology, example } = flushSync(() =>
    standalone.navigate(location.hash),
  );
  $("menu").hidePopover();
  $<HTMLDialogElement>("source-dialog").close();
  clearHover();
  method.showMethodology(methodology);
  if (!methodology && !example) dismiss();
  if (!example) {
    drawers.hideAll();
    stop();
    report.close();
    $<HTMLDialogElement>("relations").close();
    $<HTMLDetailsElement>("appearance").open = false;
  }

  document.title = methodology ? "Methodology · Armillary" : "Armillary";
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", read, { signal });
select("main");
read();

standalone.onArchive(async (data) => {
  if (signal.aborted) return;
  const logo =
    $<HTMLSelectElement>("logo").value === "Horizon" ? "Horizon" : "Original";
  lifecycle.abort();
  stop();
  clearHover();
  method.destroy();
  canvas.destroy();
  drawers.destroy();
  for (const component of [...references, reader]) await unmount(component);
  URL.revokeObjectURL(download);
  await unmount(standalone);
  document.body.dataset.offline = "";
  showReplay(data, logo);
});
