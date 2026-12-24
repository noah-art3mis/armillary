import { graphState } from "../ui/graph-state.svelte.ts";
import { pulse } from "./pulse.ts";
import { graph, type Camera } from "../prototype/graph.ts";
import { graphTools } from "./controls.ts";
import { element as $ } from "./elements.ts";
import { mapEvents } from "./events.ts";
import { thread, extractedLink } from "../projections/graph.ts";
import { evidenceCards } from "./projections.ts";
import { hidePreview } from "../prototype/preview.ts";
import { workspace } from "./workspace.svelte.ts";
import type { Cards, Translate } from "./panel-search.ts";
import type { Workbench, Selection, Sheet, Drawers } from "./workbench.ts";
type WorkspaceCards = Cards &
  Record<string, { kind: string; label: string; code: string }>;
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
  const camera: Camera = {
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
    const map = $("workbench").querySelector<HTMLElement>(".map")!;
    cards = graphState.evidence
      ? evidenceCards(current.events, t, view.snapshot)
      : mapEvents(current.events, expanded, selected, t, view.snapshot);

    graphState.expanded = expanded.size > 0;
    camera.singleBranch =
      !graphState.evidence &&
      current.status === "running" &&
      Object.values(cards).filter((card) => card.kind === "Question").length ===
        1;
    graphState.busy = current.status === "running" && !current.readOnly;
    graphState.lost = workspace.lost;
    const latest = current.events.at(-1);
    graphState.agent =
      (current.status === "running" || workspace.playback) &&
      latest?.actor &&
      ["investigator", "reader", "reviewer"].includes(latest.actor)
        ? latest.id
        : undefined;
    canvas = graph(
      map,
      (id: string, event: MouseEvent) => {
        if (
          !event.detail ||
          (event instanceof PointerEvent && event.pointerType === "touch") ||
          workspace.playing
        )
          select(id);
      },
      () => select(null),
      cards,
      {
        previous: prior,
        camera,
        decorateLinks: (links, motion, signal) =>
          pulse(
            links,
            cards,
            $<HTMLInputElement>("animate-connections"),
            motion,
            signal,
          ),
      },
    );
    refreshPins();
    for (const id of Object.keys(cards)) bindPreview($("node-" + id), id);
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
    if (reveal && graphState.evidence) graphState.evidence = false;
    if (reveal) expanded.add(thread(current.events, id)!);
    if (reveal || leavingLink) draw();
    else sheet.update(current, t, cards, id);
    canvas?.select(id);
    drawers.select(id);
    detail();
    if (id) $("inspector").focus({ preventScroll: true });
  }
  graphState.toggleBranches = () => {
    allBranches = !expanded.size;
    expanded.clear();
    draw();
    const selected = view.selection();
    if (selected && !cards[selected]) select(thread(active().events, selected));
    else if (selected) detail();
  };
  graphTools();
  graphState.project = (evidence) => {
    if (graphState.evidence === evidence) return;
    graphState.evidence = evidence;
    camera.held = false;
    draw();
    const selected = view.selection();
    if (selected && !cards[selected]) select(null);
  };

  function reset() {
    canvas?.destroy();
    canvas = null;
    camera.held = false;
    camera.positions?.clear();
    graphState.evidence = false;
    expanded.clear();
    allBranches = false;
    graphState.expanded = false;
    graphState.affected = new Set();
    graphState.step = graphState.agent = undefined;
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
      return graphState.evidence;
    },
  };
}
