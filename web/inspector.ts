import type { InvestigationEvent } from "../domain/events.ts";
import type { Translate } from "./panel-search.ts";
import { node, externalLink } from "./elements.ts";
import { eventTitle, label } from "./events.js";
import { reportDetail } from "./journal.ts";
import { caseHash } from "./home.ts";
import { sourceLink } from "../projections/graph.ts";
import { qualifiers } from "./projections.js";
import { displayTime } from "./time.js";
import { highlightedPassage } from "./excerpt.js";
import { markdownBody, reportBody } from "./report-markdown.js";
import { renderMedia } from "./media.js";
type MethodItem = {
  type: string;
  title: string;
  detail?: string;
  url?: string;
};
type InspectorItem =
  | InvestigationEvent
  | (MethodItem &
      Partial<
        Record<Exclude<keyof InvestigationEvent, keyof MethodItem>, never>
      >);

export function createInspector({
  t,
  money,
  caseTitle,
  annotate,
}: {
  t: Translate;
  money: (amount: number) => string;
  caseTitle: (id: string) => string | undefined;
  annotate: (prose: Element, item: InvestigationEvent<"report">) => void;
}) {
  function description(e: InspectorItem, code: string) {
    return [
      "#" + code,
      t(label(e)),
      e.status === "complete" ? null : e.status && t(e.status),
      e.relation && t(e.relation),
      e.cost != null && money(e.cost),
    ]
      .filter(Boolean)
      .join(" · ");
  }
  return function renderInspector(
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
    body.append(qualifiers(e, t));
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
    if (e.type === "report" && e.id !== undefined) {
      const prose = body.querySelector(".report-body");
      if (prose) annotate(prose, e);
    }
    return title;
  };
}
