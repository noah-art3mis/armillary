import type { Chip } from "./journal-view.ts";
import { mount, unmount, flushSync, untrack } from "svelte";
import InspectorSlot from "./InspectorSlot.svelte";
import InspectorLinks from "./InspectorLinks.svelte";
import { workspace } from "./workspace.svelte.ts";
import { pinnedCards } from "./pinned.ts";
import { annotateAnswer } from "./answer-links.ts";
import { icon } from "./icons.ts";
import { bindPopover, hidePreview } from "../prototype/preview.ts";
import type { SearchResult } from "../domain/events.ts";
import type { caseGraph } from "./case-graph.ts";
import type { Workbench, Drawers } from "./workbench.ts";
import type { composer } from "./composer.ts";
import type { reportDialog } from "./panels.ts";
import type { InvestigationEvent } from "../domain/events.ts";
import type { Translate } from "./panel-search.ts";
import { element as $, button } from "./elements.ts";
import { eventTitle, eventLabel, connections, impact } from "./events.ts";
type MethodItem = {
  type: string;
  title: string;
  detail?: string;
  url?: string;
};
export type InspectorItem =
  | InvestigationEvent
  | (MethodItem &
      Partial<
        Record<Exclude<keyof InvestigationEvent, keyof MethodItem>, never>
      >);

export type InspectorProps = {
  event: InspectorItem;
  title: string;
  description: string;
  stance: string | false | undefined;
  parent?: InvestigationEvent;
  t: Translate;
  byId: Workbench["byId"];
  caseTitle: (id: string) => string | undefined;
  annotate?: (body: HTMLElement) => void;
  pin?: () => void;
  preview?: boolean;
  pinned?: boolean;
  actions?: {
    correct?: (text: string) => void;
    stop?: (control: HTMLButtonElement) => void;
    links: ReturnType<typeof connections>;
    affected: string[];
    connections?: () => void;
    chip: (id: string) => Chip;
  };
};

// Each surface owns one mount. Methodology borrows the detail panel and
// temporarily detaches the investigation's nodes, so it needs its own slot.
function inspectorSlot() {
  let previous: ReturnType<typeof InspectorSlot> | undefined;
  let host: HTMLElement | undefined;
  return (target: HTMLElement, props: InspectorProps) => {
    if (previous && host === target && target.querySelector("h3"))
      previous.show(props);
    else {
      if (previous) void unmount(previous);
      target.replaceChildren();
      host = target;
      previous = mount(InspectorSlot, { target, props: { initial: props } });
    }
    flushSync();
    return { title: target.querySelector("h3")! };
  };
}

export function createInspector({
  view,
  graph,
  t,
  caseTitle,
  money,
  dialog,
  drawers,
  prepareCorrection,
  send,
}: {
  view: Workbench;
  graph: ReturnType<typeof caseGraph>;
  t: Translate;
  caseTitle: (id: string) => string | undefined;
  money: (amount: number) => string;
  dialog: ReturnType<typeof reportDialog>;
  drawers: Drawers;
  prepareCorrection: ReturnType<typeof composer>["prepareCorrection"];
  send: ReturnType<typeof composer>["send"];
}) {
  const { current: active, byId, numberFor } = view;
  const { select } = graph;
  const report = $<HTMLDialogElement>("report"),
    panel = $("detail");
  function description(e: InspectorItem, code: string) {
    return [
      "#" + code,
      eventLabel(e, t),
      e.status === "complete" ? null : e.status && t(e.status),
      e.cost != null && money(e.cost),
    ]
      .filter(Boolean)
      .join(" · ");
  }
  const detail = inspectorSlot();
  const preview = inspectorSlot();
  const method = inspectorSlot();
  const sample = inspectorSlot();

  function describe(
    e: InspectorItem,
    code: string,
    parent?: InvestigationEvent,
  ): InspectorProps {
    const title = eventTitle(e, t);
    const stance = e.stance !== e.title && e.stance !== e.detail && e.stance;
    const result = e.type === "report" && e.classification;
    let header = description(e, code);
    if (
      result &&
      ![title, stance].some(
        (text) =>
          text &&
          (text.toLowerCase() === result.toLowerCase() ||
            text.toLowerCase().startsWith(result.toLowerCase() + ":")),
      )
    ) {
      header += " · " + t(result);
    }
    const events =
      (e.type === "report" || e.type === "finding") &&
      e.id !== undefined &&
      byId(e.id) === e
        ? active().events
        : undefined;
    const annotate = events
      ? (body: HTMLElement) =>
          untrack(() => annotateAnswer(body, events, citation))
      : undefined;
    return {
      event: e,
      title,
      description: header,
      stance,
      t,
      byId,
      caseTitle,
      parent,
      annotate,
    };
  }
  function renderInspector(
    body: HTMLElement,
    e: InspectorItem,
    code: string,
    parent?: InvestigationEvent,
  ) {
    const render =
      e.id !== undefined ? sample : body === $("inspector") ? method : preview;
    return render(body, describe(e, code, parent));
  }
  function chip(id: string): Chip {
    const event = byId(id);
    return {
      id,
      code: numberFor(id),
      title: event ? eventTitle(event, t) : t("Unavailable"),
      icon: event ? icon(event.type, event.relation) : "",
      preview: (b) => bindPreview(b, id),
      open(b) {
        if (!byId(id)) return;
        $<HTMLDialogElement>("relations").close();
        if (report.open) dialog.openReference(b);
        else drawers.reveal(id);
        select(id);
      },
    };
  }
  const pinned = pinnedCards(byId, inspectContents);
  function pinAction(id: string, anchor: HTMLElement) {
    return () => {
      workspace.pause();
      pinned.add(id, anchor);
      if (anchor === panel) {
        if (report.contains(panel)) dialog.closeReference();
        else select(null);
      }
      hidePreview();
    };
  }
  function citation(id: string, result?: SearchResult) {
    // Markdown text nodes are split in place by annotateAnswer.
    const model = chip(id),
      b = button("", () => model.open(b)),
      item = byId(id)!;
    b.className = "chip citation";
    b.dataset.node = id;
    b.dataset.number = model.code;
    const label = result
      ? t("Search result") + " · " + result.title
      : eventTitle(item, t);
    b.setAttribute("aria-label", "#" + numberFor(id) + " " + label);
    if (result)
      b.addEventListener("click", () => {
        const target = Array.from(
          $("inspector").querySelectorAll<HTMLAnchorElement>(":scope > a"),
        ).find((a) => a.href === result.url);
        target?.focus();
        target?.scrollIntoView({ block: "nearest" });
      });
    b.innerHTML = model.icon;
    b.append(numberFor(id));
    bindPreview(b, id, result);
    return b;
  }
  function bindPreview(b: HTMLElement, id: string, result?: SearchResult) {
    bindPopover(
      b,
      (body: HTMLElement) => {
        if (
          b.classList.contains("point") &&
          (graph.captured || workspace.playing)
        )
          return;
        const item = byId(id);
        if (!item || report.contains(panel)) return;
        preview(body, {
          ...describe(item, numberFor(id), byId(item.parent)),
          preview: true,
          pin: pinAction(id, $("citation-preview")),
        });
        return (
          b.closest<HTMLDialogElement>("dialog[open]") ??
          (report.open ? report : $("workbench"))
        );
      },
      result,
    );
  }
  function inspect(e: InvestigationEvent) {
    const body = $("inspector");
    if (body.dataset.event !== e.id) $("detail").scrollTop = 0;
    body.dataset.event = e.id;
    body.tabIndex = -1;
    $("detail").hidden = false;
    const content = inspectContents(e);
    detail(body, { ...content, pin: pinAction(e.id, panel) });
    $("connections").hidden = !content.actions?.connections;
  }
  function inspectContents(e: InvestigationEvent): InspectorProps {
    const current = active();
    const writable = !$("compose").hidden;
    const linked = connections(current.events, e.id, view.snapshot);
    return {
      ...describe(e, numberFor(e.id), byId(e.parent)),
      actions: {
        correct: writable ? (text) => prepareCorrection(e.id, text) : undefined,
        stop:
          writable &&
          e.type === "question" &&
          current.status === "running" &&
          e.status !== "stopped"
            ? (control) => send(control, { action: "stop", target: e.id })
            : undefined,
        affected: impact(current.events, e.id),
        links: linked.filter(
          (item) =>
            item.label === "Evidence" ||
            item.label === "Used in" ||
            (graph.evidence && item.label === "From" && graph.cards[item.id]),
        ),
        connections: linked.length ? () => showConnections(e.id) : undefined,
        chip,
      },
    };
  }
  $("connections").onclick = () => {
    const id = view.selection();
    if (id) showConnections(id);
  };
  let relations: ReturnType<typeof InspectorLinks> | undefined;
  function showConnections(id: string) {
    $("relations-title").textContent = eventTitle(byId(id)!, t);
    if (relations) void unmount(relations);
    const target = $("relationships");
    target.replaceChildren();
    relations = mount(InspectorLinks, {
      target,
      props: {
        items: connections(active().events, id, view.snapshot),
        t,
        chip,
      },
    });
    flushSync();
    $<HTMLDialogElement>("relations").showModal();
  }
  $("close-relations").onclick = () =>
    $<HTMLDialogElement>("relations").close();
  $("dismiss").onclick = () => {
    if (report.contains(panel)) return dialog.closeReference();
    const id = view.selection();
    select(null);
    document.getElementById("node-" + id)?.focus({ preventScroll: true });
  };

  return {
    pinned,
    inspect,
    renderInspector,
    bindPreview,
    chip,

    citation,
  };
}
