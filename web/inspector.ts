import type { Chip } from "./journal-view.ts";
import { flushSync } from "svelte";
import { workspace } from "./workspace.svelte.ts";
import { panels } from "./panels.svelte.ts";
import type { Citation } from "./journal-view.ts";
import { icon } from "./icons.ts";
import { bindPopover, hidePreview } from "../prototype/preview.ts";
import type { SearchResult } from "../domain/events.ts";
import type { caseGraph } from "./case-graph.ts";
import type { Workbench } from "./workbench.ts";
import type { composer } from "./composer.ts";

import type { InvestigationEvent } from "../domain/events.ts";
import type { Translate } from "./panel-search.ts";
import { element as $ } from "./elements.ts";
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
  sources?: { events: InvestigationEvent[]; citation: Citation };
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

  reveal,
  prepareCorrection,
  send,
}: {
  view: Workbench;
  graph: ReturnType<typeof caseGraph>;
  t: Translate;
  caseTitle: (id: string) => string | undefined;
  money: (amount: number) => string;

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
    return {
      event: e,
      title,
      description: header,
      stance,
      t,
      byId,
      caseTitle,
      parent,
      sources: events ? { events, citation } : undefined,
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
        if (panels.reportOpen) panels.openReference(b);
        else reveal(id);
        select(id);
      },
    };
  }
  function refreshPins() {
    panels.pins = panels.pins.flatMap((pin) => {
      const item = byId(pin.id);
      return item ? [{ ...pin, content: inspectContents(item) }] : [];
    });
  }
  function pinAction(id: string, preview = false) {
    return () => {
      const item = byId(id);
      if (!item) return;
      workspace.pause();
      panels.pin(
        id,
        $(preview ? "citation-preview" : "detail"),
        inspectContents(item),
      );
      if (!preview) {
        if (panels.inReport) panels.closeReference();
        select(null);
      }
      hidePreview();
    };
  }
  function citation(id: string, result?: SearchResult): Chip {
    const model = chip(id);
    if (!result) return model;
    return {
      ...model,
      title: t("Search result") + " · " + result.title,
      preview: (button) => bindPreview(button, id, result),
      open(button) {
        model.open(button);
        const target = Array.from(
          $("inspector").querySelectorAll<HTMLAnchorElement>(":scope > a"),
        ).find((a) => a.href === result.url);
        target?.focus();
        target?.scrollIntoView({ block: "nearest" });
      },
    };
  }
  function bindPreview(b: HTMLElement, id: string, result?: SearchResult) {
    return bindPopover(
      b,
      () => {
        if (
          b.classList.contains("point") &&
          (workspace.detail || graph.captured || workspace.playing)
        )
          return;
        const item = byId(id);

        if (!item || panels.inReport) return;
        flushSync(
          () =>
            (workspace.preview = {
              ...describe(item, numberFor(id), byId(item.parent)),
              preview: true,
              pin: pinAction(id, true),
            }),
        );
        return true;
      },
      result,
    );
  }
  function inspect(e?: InvestigationEvent) {
    const reset = workspace.detail?.event.id !== e?.id;
    flushSync(
      () =>
        (workspace.detail = e
          ? { ...inspectContents(e), pin: pinAction(e.id) }
          : undefined),
    );
    if (reset && e) $("detail").scrollTop = 0;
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
    if (panels.inReport) {
      panels.closeReference();
      select(null);
      return;
    }
    const id = view.selection();
    select(null);
    document.getElementById("node-" + id)?.focus({ preventScroll: true });
  }

  return {
    refreshPins,
    inspect,
    describe,
    dismiss,
    relations,
    bindPreview,
    chip,

    citation,
  };
}
