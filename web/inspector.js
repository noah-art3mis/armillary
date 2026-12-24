import { displayTime } from "./time.js";
import { pinnedCards } from "./pinned.js";
import { annotateAnswer } from "./answer-links.js";
import { highlightedPassage } from "./excerpt.js";
import { markdownBody, reportBody } from "./report-markdown.js";
import { renderMedia, preserveMedia } from "./media.js";

import { bindPopover, hidePreview } from "../prototype/preview.js";
import { sourceLink } from "../projections/graph.js";
import { qualifiers } from "./projections.js";
import { connections, eventTitle, impact, label } from "./events.js";
import { reportDetail } from "./report-content.js";
import { icon } from "./icons.js";
import { $, button, node, externalLink } from "./dom.js";

export function inspector({
  view,
  graph,
  t,
  caseHash,
  library,
  money,
  replay,
  dialog,
  drawers,
  prepareCorrection,
  send,
}) {
  const { current, selection, byId, numberFor } = view;
  const report = $("report"),
    panel = $("detail"),
    { select } = graph;
  function chip(id) {
    return eventButton(id);
  }
  function eventButton(id, text) {
    const event = byId(id);
    if (event) text ??= eventTitle(event, t);
    const b = button(text || t("Unavailable"), () => {
      if (!byId(id)) return;
      $("relations").close();
      if (report.open) {
        dialog.openReference(b);
      } else drawers.reveal(id);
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
    t: (key) => t(key),
    byId,
    render(body, item) {
      const restore = preserveMedia(body);
      const { title, header, connected } = inspectContents(body, item);
      restore();
      if (connected)
        body.append(button(t("Connections"), () => showConnections(item.id)));
      header.remove();
      return { title: title.textContent, description: header.textContent };
    },
  });
  function pinAction(id, anchor) {
    const pin = button("", () => {
      replay.pause();
      pinned.add(id, anchor);
      if (anchor === panel) {
        if (report.contains(panel)) dialog.closeReference();
        else select(null);
      }
      hidePreview();
    });
    pin.dataset.pin = "";
    pin.className = "pin-action";
    pin.title = t("Pin");
    pin.setAttribute("aria-label", pin.title);
    pin.insertAdjacentHTML("afterbegin", icon("pin"));
    return pin;
  }
  function citation(id, result) {
    const b = chip(id),
      item = byId(id);
    b.classList.add("citation");
    const label = result
      ? t("Search result") + " · " + result.title
      : eventTitle(item, t);
    b.setAttribute("aria-label", "#" + numberFor(id) + " " + label);
    if (result)
      b.addEventListener("click", () => {
        const target = Array.from(
          $("inspector").querySelectorAll(":scope > a"),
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
  function bindPreview(b, id, result) {
    bindPopover(
      b,
      (body) => {
        if (b.classList.contains("point") && (graph.captured || replay.playing))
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
  function description(e, code) {
    return [
      "#" + code,
      t(label(e)),
      e.status === "complete" ? null : t(e.status),
      label(e) === "Context" ? null : t(e.relation),
      e.cost != null && money(e.cost),
    ]
      .filter(Boolean)
      .join(" · ");
  }
  function renderInspector(body, e, code, parent, onCorrect) {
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
    ]) {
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
        node("small", t(e.dateWarning) || displayTime(e.publishedDate)),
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
            t(result.dateWarning) || displayTime(result.publishedDate),
          ),
        );
      if (result.text) body.append(markdownBody(result.text));
    }
    for (const id of e.cases ?? []) {
      const link = node("a", library.title(id) ?? t("Earlier case") + " " + id);
      link.href = caseHash(id);
      body.append(link);
    }
    if (e.locator && !media) body.append(node("small", e.locator));
    const detail = result ? reportDetail(e) : e.detail;
    if (!media && detail && detail !== e.title && !e.results?.length)
      body.append(
        e.type === "report"
          ? reportBody(detail)
          : e.type === "source" || e.actor === "investigator"
            ? markdownBody(detail)
            : node("p", detail),
      );
    if (e.type === "report" && current() && byId(e.id) === e) {
      const prose = body.querySelector(".report-body");
      if (prose) annotateAnswer(prose, current().events, citation);
    }
    return { title, header };
  }
  function inspect(e) {
    $("expand").textContent = graph.expanded(e.id)
      ? t("Collapse branch")
      : t("Expand branch");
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
  function inspectContents(body, e) {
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
      current().status === "running" &&
      e.status !== "stopped"
    ) {
      const stop = button(t("Stop this thread"), () =>
        send(stop, { action: "stop", target: e.id }),
      );
      body.append(stop);
    }
    const affected = impact(current().events, e.id);
    if (affected.length)
      body.append(
        node("small", t("Affected conclusions")),
        ...affected.map(chip),
      );

    const linked = connections(current().events, e.id, view.snapshot);
    for (const item of linked.filter(
      (item) =>
        item.label === "Evidence" ||
        item.label === "Used in" ||
        (graph.evidence && item.label === "From" && graph.cards[item.id]),
    ))
      body.append(node("small", t(item.label)), chip(item.id));
    return { ...content, connected: linked.length > 0 };
  }
  $("connections").onclick = () => showConnections(selection());
  function showConnections(id) {
    $("relations-title").textContent = eventTitle(byId(id), t);
    $("relationships").replaceChildren(
      ...connections(current().events, id, view.snapshot).flatMap((r) => [
        node("small", t(r.label)),
        chip(r.id),
      ]),
    );
    $("relations").showModal();
  }
  $("close-relations").onclick = () => $("relations").close();
  $("dismiss").onclick = () => {
    if (report.contains(panel)) return dialog.closeReference();
    const id = selection();
    select(null);
    $("node-" + id)?.focus({ preventScroll: true });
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
