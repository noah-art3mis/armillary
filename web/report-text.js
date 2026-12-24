import { english } from "./language.js";
import { assessment } from "../projections/assessment.js";
import {
  reportModel,
  classification,
  reportHeading,
  reportDetail,
} from "./report-content.js";
import { checkLabel } from "./check-target.js";
import { isObservation } from "../domain/premises.js";
import { eventTitle } from "./events.js";
import { sourceLink } from "../projections/graph.js";

// Copy only the current assessment. Collapsed history is intentionally excluded.
export function reportText(
  state,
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
  function line(event) {
    const body =
      event === verdict
        ? [reportDetail(event)]
        : [event.title, event.detail !== event.title && event.detail];
    for (const check of event.checks ?? [])
      body.push(
        checkLabel(check, (id) => byId.get(id), t),
        check.reason,
      );
    for (const item of citations(event)) {
      const source = isObservation(item) && byId.get(item.parent);
      body.push(
        item.quote ?? eventTitle(item),
        sourceLink(item.url) ?? sourceLink(source?.url),
      );
    }
    return body.filter(Boolean).join("\n");
  }
  sections.push(verdict ? line(verdict) : t("No current verdict."));
  if (answer) sections.push(t("Investigator response"), answer.detail);
  for (const [heading, entries] of groups)
    sections.push([t(heading), ...entries.map(line)].join("\n"));
  return sections.join("\n\n");
}
