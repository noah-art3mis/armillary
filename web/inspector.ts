import { showTooltip } from "./costs.ts";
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
import { element as $, button, node, externalLink } from "./elements.ts";
import { eventTitle, label, connections, impact } from "./events.ts";
import { reportDetail } from "./report-content.ts";
import { caseHash } from "./home.ts";
import { sourceLink } from "../projections/graph.ts";
import { qualifiers } from "./projections.ts";
import { displayTime } from "./time.ts";
import { highlightedPassage } from "./excerpt.ts";
import { markdownBody, reportBody } from "./report-markdown.ts";
import { renderMedia, preserveMedia } from "./media.ts";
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
      t(label(e)),
      e.status === "complete" ? null : e.status && t(e.status),
      label(e) !== "Context" && e.relation && t(e.relation),
      e.cost != null && money(e.cost),
    ]
      .filter(Boolean)
      .join(" · ");
  }
  function renderInspector(
    body: HTMLElement,
    e: InspectorItem,
    code: string,
    parent?: InvestigationEvent,
    onCorrect?: (text: string) => void,
  ) {
    const title = node("h3", eventTitle(e, t));

    const stance = e.stance !== e.title && e.stance !== e.detail && e.stance;
    const result = e.type === "report" && e.classification;
    const header = node("small", description(e, code));
    if (
      result &&
      ![title.textContent, stance].some(
        (text) =>
          text &&
          (text.toLowerCase() === result.toLowerCase() ||
            text.toLowerCase().startsWith(result.toLowerCase() + ":")),
      )
    ) {
      header.append(" · ", t(result));
    }
    body.replaceChildren(header, title);
    if (stance) {
      const assessment = node("p", stance);
      assessment.className = "card-assessment";
      body.append(assessment);
    }

    for (const [title, url] of [
      ["Original ↗", sourceLink(e.url)],
      [t("Archived ↗"), sourceLink(e.original, true)],
    ] as const) {
      if (!url) continue;
      body.append(externalLink(title, url));
    }
    const media = renderMedia(body, e, onCorrect, t);
    body.append(qualifiers(e, t, byId));
    if (e.uncertainty)
      body.append(node("small", t("Uncertainty") + " · " + e.uncertainty));
    if (e.time || e.place)
      body.append(
        node(
          "small",
          [displayTime(e.time), e.place].filter(Boolean).join(" · "),
        ),
      );
    if (e.query) body.append(node("code", e.query));
    if (e.excludedByDate)
      body.append(
        node("small", t("Excluded by date") + " · " + e.excludedByDate),
      );
    if (e.dateWarning || e.publishedDate)
      body.append(
        node(
          "small",
          e.dateWarning ? t(e.dateWarning) : displayTime(e.publishedDate),
        ),
      );
    if (!media && e.quote) {
      body.append(
        highlightedPassage(parent?.detail ?? "", e.quote) ??
          node("blockquote", e.quote),
      );
    }
    for (const result of e.results ?? []) {
      const url = sourceLink(result.url);
      if (url) body.append(externalLink(result.title || url, url));
      else body.append(node("strong", result.title || result.url));
      if (result.dateWarning || result.publishedDate)
        body.append(
          node(
            "small",
            result.dateWarning
              ? t(result.dateWarning)
              : displayTime(result.publishedDate),
          ),
        );
      if (result.text) body.append(markdownBody(result.text));
    }
    for (const id of e.cases ?? []) {
      const link = node("a", caseTitle(id) ?? t("Earlier case") + " " + id);
      link.href = caseHash(id);
      body.append(link);
    }
    if (e.locator && !media && !/^Characters \d+–\d+$/.test(e.locator))
      body.append(node("small", e.locator));
    const detail = result ? reportDetail(e) : e.detail;
    if (!media && detail && detail !== e.title && !e.results?.length)
      body.append(
        e.type === "report"
          ? reportBody(detail)
          : e.type === "source" || e.actor === "investigator"
            ? markdownBody(detail)
            : node("p", detail),
      );
    if ((e.type === "report" || e.type === "finding") && e.id !== undefined) {
      const prose = body.querySelector(".report-body");
      if (prose && byId(e.id) === e)
        annotateAnswer(prose, active().events, citation);
    }
    return { title, header };
  }
  function chip(id: string) {
    return eventButton(id);
  }
  function eventButton(id: string, text?: string) {
    const event = byId(id);
    if (event) text ??= eventTitle(event, t);
    const b = button(text || t("Unavailable"), () => {
      if (!byId(id)) return;
      $<HTMLDialogElement>("relations").close();
      if (report.open) dialog.openReference(b);
      else drawers.reveal(id);
      select(id);
    });
    b.className = "chip";
    b.dataset.node = id;
    b.dataset.number = numberFor(id);
    if (event)
      b.insertAdjacentHTML("afterbegin", icon(event.type, event.relation));
    return b;
  }
  const pinned = pinnedCards({
    button,
    t: (key: string) => t(key),
    byId,
    render(body: HTMLElement, item: InvestigationEvent) {
      const restore = preserveMedia(body);
      const { title, header, connected } = inspectContents(body, item);
      restore();
      if (connected)
        body.append(button(t("Connections"), () => showConnections(item.id)));
      header.remove();
      return { title: title.textContent, description: header.textContent };
    },
  });
  function pinAction(id: string, anchor: HTMLElement) {
    const pin = button("", () => {
      workspace.pause();
      pinned.add(id, anchor);
      if (anchor === panel) {
        if (report.contains(panel)) dialog.closeReference();
        else select(null);
      }
      hidePreview();
    });
    pin.dataset.pin = "";
    pin.setAttribute("aria-label", t("Pin"));
    const tip = node("span", t("Pin"));
    tip.className = "pin-tip";
    tip.popover = "manual";
    tip.setAttribute("role", "tooltip");
    pin.append(tip);
    const show = () => showTooltip(pin, tip);
    const hide = () => tip.hidePopover();
    pin.onfocus = show;
    pin.onpointerenter = show;
    pin.onblur = hide;
    pin.onpointerleave = hide;
    pin.addEventListener("click", hide);
    pin.onkeydown = (event) => {
      if (event.key === "Escape" && tip.matches(":popover-open")) {
        event.preventDefault();
        event.stopPropagation();
        hide();
      }
    };
    pin.insertAdjacentHTML("afterbegin", icon("pin"));
    return pin;
  }
  function citation(id: string, result?: SearchResult) {
    const b = chip(id),
      item = byId(id)!;
    b.classList.add("citation");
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
    b.replaceChildren();
    b.innerHTML = icon(item.type, item.relation);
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
        renderInspector(body, item, numberFor(id), byId(item.parent));
        body.prepend(pinAction(id, $("citation-preview")));
        return report.open ? report : $("workbench");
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
    const { title, connected } = inspectContents(body, e);
    $("connections").hidden = !connected;
    title.id = "detail-title";
    title.after(pinAction(e.id, panel));
  }
  function inspectContents(body: HTMLElement, e: InvestigationEvent) {
    const current = active();
    const content = renderInspector(
      body,
      e,
      numberFor(e.id),
      byId(e.parent),
      $("compose").hidden ? undefined : (text) => prepareCorrection(e.id, text),
    );
    if (
      !$("compose").hidden &&
      e.type === "question" &&
      current.status === "running" &&
      e.status !== "stopped"
    ) {
      const stop = button(t("Stop this thread"), () =>
        send(stop, { action: "stop", target: e.id }),
      );
      body.append(stop);
    }
    const affected = impact(current.events, e.id);
    if (affected.length)
      body.append(
        node("small", t("Affected conclusions")),
        ...affected.map(chip),
      );

    const linked = connections(current.events, e.id, view.snapshot);
    body.append(
      ...connectionGroups(
        linked.filter(
          (item) =>
            item.label === "Evidence" ||
            item.label === "Used in" ||
            (graph.evidence && item.label === "From" && graph.cards[item.id]),
        ),
      ),
    );
    return { ...content, connected: linked.length > 0 };
  }
  $("connections").onclick = () => {
    const id = view.selection();
    if (id) showConnections(id);
  };
  function connectionGroups(items: ReturnType<typeof connections>) {
    return Array.from(
      Map.groupBy(items, (item) => item.label),
      ([label, group]) => {
        const section = node("div");
        section.className = "connection-group";
        section.append(
          node("small", t(label)),
          ...group.map((item) => chip(item.id)),
        );
        return section;
      },
    );
  }
  function showConnections(id: string) {
    const current = active();
    $("relations-title").textContent = eventTitle(byId(id)!, t);
    $("relationships").replaceChildren(
      ...connectionGroups(connections(current.events, id, view.snapshot)),
    );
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
    eventButton,
    citation,
  };
}
