import { pulse } from "./pulse.js";
import { graph } from "../prototype/graph.js";
import { graphTools } from "./controls.ts";
import { element as $ } from "./elements.ts";
import { mapEvents } from "./events.js";
import { thread, extractedLink } from "../projections/graph.ts";
import { evidenceCards } from "./projections.js";
import { hidePreview } from "../prototype/preview.js";
import { workspace } from "./workspace.svelte.ts";
import type { Cards, Translate } from "./panel-search.ts";
import type { Workbench, Selection, Sheet, Drawers } from "./workbench.ts";
type WorkspaceCards = Cards &
  Record<string, { kind: string; label: string; code: string }>;
type GraphLink = {
  target: { id: string };
  el: SVGPathElement;
  gradient: SVGLinearGradientElement;
};

export function caseGraph({
  view,
  changeSelection,
  t,
  sheet,
  drawers,
  detail,
  refreshPins,
  bindPreview,
}: {
  view: Workbench;
  changeSelection(id: Selection): void;
  t: Translate;
  sheet: Sheet;
  drawers: Drawers;
  detail(): void;
  refreshPins(): void;
  bindPreview(button: HTMLElement, id: string): void;
}) {
  const { current: active, byId } = view;
  let cards: WorkspaceCards = {};
  let canvas: ReturnType<typeof graph> | null;
  const expanded = new Set<string>();
  let allBranches = false;
  const camera: {
    held: boolean;
    positions?: Map<string, { x: number; y: number }>;
    projection?: boolean;
    hold(): void;
  } = {
    held: false,
    hold() {
      camera.held = true;
    },
  };
  function draw() {
    const selected = view.selection();
    const current = active();
    if (canvas?.captured) {
      canvas.captured.addEventListener("lostpointercapture", refreshAfterDrag, {
        once: true,
      });
      return;
    }
    hidePreview();
    const focus = document.activeElement?.closest(".point")?.id;
    const prior = canvas?.snapshot();
    canvas?.destroy();
    if (allBranches)
      for (const e of current.events)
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
      ? evidenceCards(current.events, t, view.snapshot)
      : mapEvents(current.events, expanded, selected, t, view.snapshot);

    $("expand").hidden = Boolean(camera.projection);
    $("branches-toggle").hidden = Boolean(camera.projection);
    const toggle = $("branches-toggle");
    toggle.title = expanded.size
      ? t("Collapse all branches")
      : t("Expand all branches");
    toggle.setAttribute("aria-label", toggle.title);
    toggle.querySelector("span")!.textContent = expanded.size
      ? t("Collapse all")
      : t("Expand all");
    toggle
      .querySelector("path")!
      .setAttribute(
        "d",
        expanded.size
          ? "M6 4l6 6 6-6M6 20l6-6 6 6"
          : "M6 9l6-6 6 6M6 15l6 6 6-6",
      );
    canvas = graph(
      map,
      (id: string, event: PointerEvent) => {
        if (!event.detail || event.pointerType === "touch" || workspace.playing)
          select(id);
      },
      () => select(null),
      cards,
      prior,
      camera,
      (links: GraphLink[], motion: MediaQueryList, signal: AbortSignal) =>
        pulse(links, cards, $("animate-connections"), motion, signal),
    );
    document
      .getElementById("node-claim")
      ?.setAttribute(
        "aria-busy",
        String(current.status === "running" && !current.readOnly),
      );
    refreshPins();
    for (const id of Object.keys(cards)) bindPreview($("node-" + id), id);
    const latest = current.events.at(-1);
    if (
      (current.status === "running" || workspace.playback) &&
      latest?.actor &&
      ["investigator", "reader", "reviewer"].includes(latest.actor)
    )
      document
        .getElementById("node-" + latest.id)
        ?.setAttribute("data-agent", "");
    canvas.select(selected);
    if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
    sheet.update(current, t, cards, selected);
  }
  function refreshAfterDrag(event: Event) {
    // Let the browser dispatch the click before replacing its target.
    requestAnimationFrame(() => {
      if (event.target instanceof Node && event.target.isConnected) draw();
    });
  }
  function select(id: Selection) {
    const current = active();
    if (id) workspace.pause();
    hidePreview();
    const previous = byId(view.selection());
    const leavingLink =
      previous && previous.id !== id && extractedLink(previous);
    changeSelection(id);
    const reveal = id && !cards[id];
    if (reveal && camera.projection) camera.projection = undefined;
    if (reveal) expanded.add(thread(current.events, id)!);
    if (reveal || leavingLink) draw();
    else sheet.update(current, t, cards, id);
    canvas?.select(id);
    drawers.select(id);
    detail();
    if (id) $("inspector").focus({ preventScroll: true });
  }
  $("branches-toggle").onclick = () => {
    allBranches = !expanded.size;
    expanded.clear();
    draw();
    const selected = view.selection();
    if (selected && !cards[selected]) select(thread(active().events, selected));
    else if (selected) detail();
  };
  $("expand").onclick = () => {
    allBranches = false;
    const selected = view.selection();
    if (!selected) return;
    const branch = thread(active().events, selected)!;
    if (expanded.has(branch)) expanded.delete(branch);
    else expanded.add(branch);
    draw();
    if (!document.getElementById("node-" + selected)) select(branch);
    else detail();
  };
  const viewRow = graphTools();
  for (const id of ["open-investigation", "open-evidence"]) {
    const button = $(id);
    viewRow.append(button);
    button.onclick = () => {
      const evidence = id === "open-evidence";
      if (Boolean(camera.projection) === evidence) return;
      camera.projection = evidence;
      camera.held = false;
      draw();
      const selected = view.selection();
      if (selected && !cards[selected]) select(null);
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
    expanded(id: string) {
      return expanded.has(thread(active().events, id)!);
    },
  };
}
