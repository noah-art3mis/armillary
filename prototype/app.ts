import { flushSync, unmount } from "svelte";
import { showReplay } from "../replay/mount.ts";
import { element as $ } from "../web/elements.ts";

import { mountMethodology } from "./methodology.ts";
import { standalone } from "./mount.ts";
import { nodePreview } from "./preview.ts";
import {
  workbenchControls,
  workspaceDetail,
} from "../ui/graph-state.svelte.ts";
import { graph } from "./graph.ts";
import { records, returnSteps } from "./session.ts";
let report = $<HTMLDialogElement>("report");

const method = mountMethodology();
const lifecycle = new AbortController();
const { signal } = lifecycle;
const motion = matchMedia("(prefers-reduced-motion: reduce)");
function draw() {
  return graph(
    document.querySelector<HTMLElement>("#example .map")!,
    inspect,
    dismiss,
    records,
    { redraw },
  );
}
let canvas = draw();
function redraw() {
  canvas.destroy();
  canvas = draw();
  canvas.select(active);
  bind(records);
}
let active = "main",
  frame: number;
let detail = workspaceDetail();

function follow(id: string) {
  drawers.reveal(id);
  inspect(id);
}
let drawers = standalone.connect(follow, dismiss);
function select(id: string) {
  active = id;
  canvas.select(id);
  standalone.select(id);
}
const { clear: clearHover, bind } = nodePreview(standalone, renderDetail);
bind(records);
workbenchControls.reconnect = () => {
  report = $("report");
  if (detail.isConnected) return;
  clearHover();
  drawers.destroy();
  drawers = standalone.connect(follow, dismiss);
  detail = workspaceDetail();
  redraw();
};
function inspect(id: string) {
  clearHover();
  if (report.open) report.close();
  stop();
  select(id);
  renderDetail(id);
  detail.scrollIntoView({ block: "nearest" });
  $("node-" + id).scrollIntoView({ block: "nearest" });
}
function renderDetail(id: string, above?: boolean) {
  flushSync(() => standalone.display(id, above));
  detail.scrollTop = 0;
}
function dismiss() {
  clearHover();
  if (detail.contains(document.activeElement)) $("node-" + active).focus();
  standalone.display();
}
document.addEventListener(
  "keydown",
  (event) => {
    if (document.body.hasAttribute("data-offline")) return;
    if (
      event.key === "Escape" &&
      !document.querySelector(":modal, :popover-open")
    ) {
      if (!drawers.escape(!standalone.inspecting())) dismiss();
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
  workbenchControls.reconnect = undefined;
  method.destroy();
  canvas.destroy();
  drawers.destroy();
  await unmount(standalone);
  document.body.dataset.offline = "";
  showReplay(data, logo);
});
