import type { Chip } from "./journal-view.ts";
import { flushSync, untrack } from "svelte";
import { workspace } from "./workspace.svelte.ts";
import { pinnedCards } from "./pinned.ts";
import { annotateAnswer } from "./answer-links.ts";
import { icon } from "./icons.ts";
import { bindPopover, hidePreview } from "../prototype/preview.ts";
import type { SearchResult } from "../domain/events.ts";
import type { caseGraph } from "./case-graph.ts";
import type { Workbench } from "./workbench.ts";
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

export function createInspector({
  view,
  graph,
  t,
  caseTitle,
  money,
  dialog,
  reveal,
  prepareCorrection,
  send,
}: {
  view: Workbench;
  graph: ReturnType<typeof caseGraph>;
  t: Translate;
  caseTitle: (id: string) => string | undefined;
  money: (amount: number) => string;
  dialog: () => ReturnType<typeof reportDialog>;
  reveal: (id: string) => void;
  prepareCorrection: ReturnType<typeof composer>["prepareCorrection"];
  send: ReturnType<typeof composer>["send"];
}) {
  const { current: active, byId, numberFor } = view;
  const { select } = graph;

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
        const { report } = dialog();
        if (!report.open) reveal(id);
        select(id);
        if (report.open) {
          dialog().openReference(b);
          $("inspector").focus({ preventScroll: true });
        }
      },
    };
  }
  const pinned = pinnedCards(byId, inspectContents);
  function pinAction(id: string, anchor: HTMLElement) {
    return () => {
      workspace.pause();
      pinned.add(id, anchor);
      const { report, panel } = dialog();
      if (anchor === panel) {
        if (report.contains(panel)) dialog().closeReference();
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
      () => {
        if (
          b.classList.contains("point") &&
          (workspace.detail || graph.captured || workspace.playing)
        )
          return;
        const item = byId(id);
        const { report, panel } = dialog();
        if (!item || report.contains(panel)) return;
        flushSync(
          () =>
            (workspace.preview = {
              ...describe(item, numberFor(id), byId(item.parent)),
              preview: true,
              pin: pinAction(id, $("citation-preview")),
            }),
        );
        return report.open ? report : $("workbench");
      },
      result,
    );
  }
  function inspect(e?: InvestigationEvent) {
    const { panel } = dialog();
    if (workspace.detail?.event.id !== e?.id) panel.scrollTop = 0;
    flushSync(
      () =>
        (workspace.detail = e
          ? { ...inspectContents(e), pin: pinAction(e.id, panel) }
          : undefined),
    );
  }
  function inspectContents(e: InvestigationEvent): InspectorProps {
    const current = active();
    const writable = workspace.actions?.compose;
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
  function relations(id: string) {
    return {
      title: eventTitle(byId(id)!, t),
      items: connections(active().events, id, view.snapshot),
      t,
      chip,
    };
  }
  function showConnections(id: string) {
    flushSync(() => (workspace.relations = relations(id)));
    $<HTMLDialogElement>("relations").showModal();
  }
  function dismiss() {
    const { report, panel } = dialog();
    if (report.contains(panel)) return dialog().closeReference();
    const id = view.selection();
    select(null);
    document.getElementById("node-" + id)?.focus({ preventScroll: true });
  }

  return {
    pinned,
    inspect,
    describe,
    dismiss,
    relations,
    bindPreview,
    chip,

    citation,
  };
}
