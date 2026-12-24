import type { InvestigationEvent as Event } from "../domain/events.ts";
import type { LogState, ReportState, Row, Translate } from "./journal.ts";
import { assessment } from "../projections/assessment.ts";
import { investigatorUpdate } from "../domain/conversation.ts";
import { isObservation } from "../domain/premises.ts";
import { eventTitle } from "./events.ts";
import { assessHistory } from "../domain/dependencies.ts";

import { classifications } from "../domain/classifications.ts";
import { emptyTurn, sourceLink } from "../projections/graph.ts";
const inactive = (e: Event) =>
  e.status === "stopped" || e.status === "outdated";
export function outcome(
  { status, events }: Pick<LogState, "status" | "events">,
  view = assessment(events),
) {
  if (status === "incomplete") return "Incomplete investigation";
  if (status !== "done") return status;
  const { verdict } = view;
  return verdict ? classification(verdict) : "Provisional assessment";
}

export function finalNote(state: LogState) {
  if (!["done", "incomplete"].includes(state.status)) return;
  const last = state.events.findLast((e) => !emptyTurn(e));
  if (!last || !investigatorUpdate(last) || inactive(last)) return;
  if (state.events.findLast((e) => e.actor === "user")?.intent === "question")
    return;
  return last;
}

export function classification(verdict?: Event) {
  return (
    verdict?.classification ??
    (verdict && classifications.some((c) => c === verdict.title)
      ? verdict.title
      : "Unclassified")
  );
}
export function reportSummary(verdict: Event, claim: string) {
  const title = eventTitle(verdict);
  return title === classification(verdict) || title === claim ? "" : title;
}
export function reportDetail(verdict: Event) {
  const text = verdict.detail;
  if (!text || text === verdict.title) return "";
  const prefix =
    /^(?:classification|verdict):[ \t]*(.+?)(?:\.[ \t]+(?=\S)|\.?[ \t]*(?:\r?\n|$))/iu.exec(
      text,
    );
  return prefix?.[1].toLowerCase() === classification(verdict).toLowerCase()
    ? text.slice(prefix[0].length).trimStart()
    : text;
}
export function reportHeading(state: LogState, verdict?: Event) {
  if (state.status === "incomplete") return "Incomplete investigation";
  return verdict && state.status === "done"
    ? "Verdict"
    : "Provisional assessment";
}

function searchCoverage(events: Event[], t: Translate): Row[] {
  const searches = events.filter((e) => e.type === "search");
  if (!searches.length) return [];
  const results = searches.flatMap((e) => e.results ?? []);
  // The reader saves a document once, independent of page fragments.
  const documentUrl = (item: { url?: string }) =>
    sourceLink(item.url)?.split("#", 1)[0];
  const urls = new Set(results.map(documentUrl).filter(Boolean));
  const opened = new Set(
    events
      .filter((e) => e.type === "source")
      .map(documentUrl)
      .filter((url) => urls.has(url)),
  );
  return [
    ["Searches", searches.length],
    ["Results", results.length],
    ["Unique URLs", urls.size],
    ["Opened", urls.size ? opened.size + " " + t("of") + " " + urls.size : "0"],
  ];
}

export function coverageRows(
  events: Event[],
  t: Translate,
  view = assessHistory(events),
): Row[][] {
  const docs = events.filter((e) => e.type === "source");
  const priorCase = (e: Event<"source">) => e.fromCase ?? e.sourceGroup;
  const cases = new Set(docs.map(priorCase).filter(Boolean));
  const { current: active, gaps } = view;
  const findings = active.filter((e) => e.type === "finding");
  const context = findings.filter((e) => e.relation === "context").length;
  const row = (items: Row[]) => items.filter(([, count]) => count);
  return [
    searchCoverage(events, t),
    row([
      ["Documents", docs.length],
      ["PDFs", docs.filter((e) => e.mime === "application/pdf").length],
      [
        "Uploads",
        docs.filter((e) => e.origin === "upload" && !priorCase(e) && !e.url)
          .length,
      ],
      [
        "Fact-checks (title match)",
        docs.filter(
          (e) =>
            e.title !== e.url &&
            /\bfact[ -]?check(?:ing|ed|s)?\b|[–—|-]\s*Full Fact\s*$/iu.test(
              e.title,
            ),
        ).length,
      ],
      ["Earlier cases consulted", cases.size],
    ]),
    row([
      ["Assertions", active.filter((e) => e.type === "assertion").length],
      ["Observations", active.filter((e) => e.type === "observation").length],
      ["Passages", active.filter((e) => e.type === "passage").length],
      ["Context findings", context],
      [context ? "Other findings" : "Findings", findings.length - context],
      ["Gaps", gaps.size],
    ]),
  ]
    .filter((group) => group.length)
    .map((rows) => rows.map(([name, value]) => [t(name), value]));
}

export function reportSections({
  investigation,
  findings,
  unresolved,
  leads,
}: ReturnType<typeof assessment>): [string, Event[]][] {
  return [
    [
      "Corrections",
      investigation.filter((e) => e.type === "correction" && !inactive(e)),
    ],
    ["Context and scope", findings.filter((e) => e.relation === "context")],
    ["Findings and evidence", findings.filter((e) => e.relation !== "context")],
    ["Open questions", unresolved],
    ["Possible next steps", leads],
  ];
}
export function reportModel(
  state: ReportState,
  t: Translate,
  view: ReturnType<typeof assessment>,
) {
  const { byId, verdict, investigation } = view;
  const sections = reportSections(view).filter(([, entries]) => entries.length);
  // Keep linked findings as references. Their evidence has its own section.
  function citations(event: Event) {
    const ids = new Set(event.links);
    for (const id of ids) {
      const item = byId.get(id);
      if (item?.type === "assertion")
        for (const ref of item.links ?? []) {
          const premise = byId.get(ref);
          if (premise && isObservation(premise)) ids.add(ref);
        }
    }
    return [...ids]
      .map((id) => byId.get(id))
      .filter((item): item is Event => !!item);
  }
  return {
    sections,
    citations,
    byId,
    conclusion: verdict && reportSummary(verdict, state.title),
    coverage: coverageRows(investigation, t, view),
    answer: finalNote({ ...state, events: investigation }),
  };
}
