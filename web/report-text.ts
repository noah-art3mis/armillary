import type { InvestigationEvent as Event } from "../domain/events.ts";
import type { ReportState } from "./journal.ts";
import { english } from "./language.ts";
import { assessment } from "../projections/assessment.ts";
import {
  reportModel,
  classification,
  reportHeading,
  reportDetail,
} from "./report-content.ts";
import { checkLabel } from "./check-target.ts";
import { isObservation } from "../domain/premises.ts";
import { eventTitle } from "./events.ts";
import { sourceLink } from "../projections/graph.ts";

// Copy only the current assessment. Collapsed history is intentionally excluded.
export function reportText(
  state: ReportState,
  t = english,
  view = assessment(state.events),
) {
  const { verdict } = view;
  const {
    sections: groups,
    citations,
    byId,
    conclusion,
    coverage,
    answer,
  } = reportModel(state, t, view);
  const sections = [
    ...(conclusion
      ? [conclusion, t(classification(verdict)) + ": “" + state.title + "”"]
      : [t(classification(verdict)), state.title]),
    t(reportHeading(state, verdict)),
    ...coverage.map((group) => group.map((pair) => pair.join(" ")).join(" · ")),
  ];
  function line(event: Event) {
    const body: (string | boolean | undefined | null)[] =
      event === verdict
        ? [reportDetail(event)]
        : [event.title, event.detail !== event.title && event.detail];
    for (const check of event.checks ?? [])
      body.push(
        checkLabel(check, (id: string) => byId.get(id), t),
        check.reason,
      );
    for (const item of citations(event)) {
      const source =
        isObservation(item) && item.parent ? byId.get(item.parent) : undefined;
      body.push(
        item.quote ?? eventTitle(item),
        sourceLink(item.url) ?? sourceLink(source?.url),
      );
    }
    return body.filter(Boolean).join("\n");
  }
  sections.push(verdict ? line(verdict) : t("No current verdict."));
  if (answer?.detail) sections.push(t("Investigator response"), answer.detail);
  for (const [heading, entries] of groups)
    sections.push([t(heading), ...entries.map(line)].join("\n"));
  return sections.join("\n\n");
}
