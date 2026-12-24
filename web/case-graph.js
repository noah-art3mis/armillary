import { pulse } from "./pulse.js";
import { graph } from "../prototype/graph.js";

import { $ } from "./dom.js";
import { mapEvents } from "./events.js";
import { thread, extractedLink } from "../projections/graph.js";
import { evidenceCards } from "./projections.js";
import { hidePreview } from "../prototype/preview.js";

export function caseGraph({
  view,
  changeSelection,
  t,
  replay,
  sheet,
  drawers,
  detail,
  refreshPins,
  bindPreview,
}) {
  const { current, selection, byId } = view;
  let cards = {};
  let canvas;
  const expanded = new Set();
  let allBranches = false;
  const camera = {
    held: false,
    hold() {
      camera.held = true;
    },
  };
  function draw() {
    if (canvas?.captured) {
      canvas.captured.addEventListener("lostpointercapture", refreshAfterDrag, {
        once: true,
      });
      return;
    }
    hidePreview();
    const focus = document.activeElement.closest(".point")?.id;
    const prior = canvas?.snapshot();
    canvas?.destroy();
    if (allBranches)
      for (const e of current().events)
        if (e.type === "claim" || e.type === "question") expanded.add(e.id);
    const map = $("workbench").querySelector(".map");
    $("open-investigation").setAttribute(
      "aria-pressed",
      String(!camera.projection),
    );
    $("open-evidence").setAttribute(
      "aria-pressed",
      String(!!camera.projection),
    );
    cards = camera.projection
      ? evidenceCards(current().events, t, view.snapshot)
      : mapEvents(current().events, expanded, selection(), t, view.snapshot);

    $("expand").hidden = Boolean(camera.projection);
    $("branches-toggle").disabled = Boolean(camera.projection);
    const toggle = $("branches-toggle");
    toggle.title = expanded.size
      ? t("Collapse all branches")
      : t("Expand all branches");
    toggle.setAttribute("aria-label", toggle.title);
    toggle.querySelector("span").textContent = expanded.size
      ? t("Collapse all")
      : t("Expand all");
    toggle
      .querySelector("path")
      .setAttribute(
        "d",
        expanded.size
          ? "M6 4l6 6 6-6M6 20l6-6 6 6"
          : "M6 9l6-6 6 6M6 15l6 6 6-6",
      );
    canvas = graph(
      map,
      (id, event) => {
        if (!event.detail || event.pointerType === "touch" || replay.playing)
          select(id);
      },
      () => select(null),
      cards,
      prior,
      camera,
      (links, motion, signal) =>
        pulse(links, cards, $("animate-connections"), motion, signal),
    );
    $("node-claim")?.setAttribute(
      "aria-busy",
      String(current().status === "running" && !current().readOnly),
    );
    refreshPins();
    for (const id of Object.keys(cards)) bindPreview($("node-" + id), id);
    const latest = current().events.at(-1);
    if (
      (current().status === "running" || replay.source) &&
      ["investigator", "reader", "reviewer"].includes(latest?.actor)
    )
      $("node-" + latest.id)?.setAttribute("data-agent", "");
    canvas.select(selection());
    if (focus) $(focus)?.focus({ preventScroll: true });
    sheet.update(current(), t, cards, selection());
  }
  function refreshAfterDrag(event) {
    // Let the browser dispatch the click before replacing its target.
    requestAnimationFrame(() => {
      if (event.target.isConnected) draw();
    });
  }
  function select(id) {
    if (id) replay.pause();
    hidePreview();
    const leavingLink = selection() !== id && extractedLink(byId(selection()));
    changeSelection(id);
    const reveal = id && !cards[id];
    if (reveal && camera.projection) camera.projection = undefined;
    if (reveal) expanded.add(thread(current().events, id));
    if (reveal || leavingLink) draw();
    else sheet.update(current(), t, cards, selection());
    canvas?.select(id);
    drawers.select(id);
    detail();
    if (id) $("inspector").focus({ preventScroll: true });
  }
  $("branches-toggle").onclick = () => {
    allBranches = !expanded.size;
    expanded.clear();
    draw();
    if (selection() && !cards[selection()])
      select(thread(current().events, selection()));
    else if (selection()) detail();
  };
  $("expand").onclick = () => {
    allBranches = false;
    const branch = thread(current().events, selection());
    if (expanded.has(branch)) expanded.delete(branch);
    else expanded.add(branch);
    draw();
    if (!$("node-" + selection())) select(branch);
    else detail();
  };
  const toolbar = document.querySelector("#example .graph-controls");
  const layoutRow = toolbar.querySelector(".control-row");
  const viewRow = document.createElement("div");
  viewRow.className = layoutRow.className = "control-row graph-pair";
  layoutRow.after(viewRow);
  // Use the free space beside the tools only when the complete group fits.
  const notesSlot = $("notes").closest(".notes-slot");
  const alignTools = new ResizeObserver(() => {
    const inset = parseFloat(getComputedStyle(toolbar).paddingLeft);
    const status = $("status");
    const spare = (toolbar.parentElement.clientWidth - toolbar.offsetWidth) / 2;
    const left =
      status.parentElement === $("case-summary")
        ? status.offsetWidth + inset
        : 0;
    const right = $("notes").hidden ? 0 : notesSlot.offsetWidth + inset;
    const shift = Math.max(0, right - spare);
    const beside = spare - shift >= left;
    toolbar.style.setProperty("--shift", (beside ? -shift : 0) + "px");
    $("example").toggleAttribute("data-side-log", beside && right > 0);
    $("example").toggleAttribute(
      "data-side-verdict",
      spare >= left && toolbar.offsetHeight >= status.offsetHeight,
    );
  });
  for (const item of [toolbar, toolbar.parentElement, $("status"), $("notes")])
    alignTools.observe(item);
  for (const id of ["open-investigation", "open-evidence"]) {
    const button = $(id);
    viewRow.append(button);
    button.onclick = () => {
      const evidence = id === "open-evidence";
      if (Boolean(camera.projection) === evidence) return;
      camera.projection = evidence;
      camera.held = false;
      draw();
      if (selection() && !cards[selection()]) select(null);
    };
  }

  function reset() {
    canvas?.destroy();
    canvas = null;
    camera.held = false;
    camera.positions?.clear();
    camera.projection = undefined;
    expanded.clear();
    allBranches = false;
    cards = {};
  }
  return {
    draw,
    select,
    reset,
    get captured() {
      return canvas?.captured;
    },
    get cards() {
      return cards;
    },
    get evidence() {
      return !!camera.projection;
    },
    expanded(id) {
      return expanded.has(thread(current().events, id));
    },
  };
}
