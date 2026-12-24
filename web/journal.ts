import type { InvestigationEvent as Event, Failure } from "../domain/events.ts";
import { assessHistory } from "../domain/dependencies.ts";
import { partition } from "../domain/history.ts";
import { classifications } from "../domain/classifications.ts";
import { emptyTurn, sourceLink } from "../projections/graph.ts";
import { english } from "./language.js";
import { openLead, housekeeping, eventTitle, label } from "./events.js";
export type Translate = (text: string) => string;
export type LogState = {
  id: string;
  events: Event[];
  status: string;
  failures?: Failure[];
};
export type ReportState = LogState & { title: string };
export type Entry = {
  event: Event;
  sources: Event<"source">[];
  leads: Event<"lead">[];
  errors?: Event<"execution">[];
};
export type Row = [string, string | number];
export function journal(events: Event[], activity = false) {
  const entries: Entry[] = [],
    byId = new Map<string | undefined, Entry>();
  const { conversation, verdict } = partition(events);
  const errors = activity ? [] : events.filter((e) => e.type === "execution");
  for (const event of events) {
    if (
      !activity &&
      event.type === "report" &&
      event !== verdict &&
      !conversation.has(event.id)
    )
      continue;
    if (!activity && event.type === "execution") {
      if (event === errors.at(-1))
        entries.push({ event, errors, sources: [], leads: [] });
      continue;
    }
    if (emptyTurn(event) || (!activity && housekeeping(event))) continue;
    const parent = byId.get(event.parent);
    if (
      !activity &&
      parent &&
      event.type === "source" &&
      parent.event.type === "note"
    ) {
      parent.sources.push(event);
      byId.set(event.id, parent);
    } else if (
      !activity &&
      parent &&
      event.type === "lead" &&
      event.actor === "reader"
    ) {
      parent.leads.push(event);
    } else {
      const row: Entry = { event, sources: [], leads: [] };
      entries.push(row);
      byId.set(event.id, row);
    }
  }
  return entries;
}
const inactive = (e: Event) =>
  e.status === "stopped" || e.status === "outdated";
export function assessment(events: Event[]) {
  const {
    investigation,
    conversation,
    verdict,
    current: active,
    gaps,
  } = partition(events);
  const findings = active.filter((e) => e.type === "finding");

  const answered = new Set(
    findings
      .filter((e) => e.relation !== "insufficient" && e.relation !== "context")
      .map((e) => e.parent),
  );

  return {
    investigation,
    current: active,
    conversation,
    findings,
    verdict,
    previous: investigation.filter((e) => e.type === "report" && e !== verdict),
    unresolved: active.filter(
      (e) =>
        (e.type === "gap" && gaps.has(e.id)) ||
        (e.type === "question" && !answered.has(e.id)),
    ),
    leads: active.filter(openLead),
  };
}

export function outcome({
  status,
  events,
}: Pick<LogState, "status" | "events">) {
  if (status === "incomplete") return "Incomplete investigation";
  if (status !== "done") return status;
  const { verdict } = assessment(events);
  return verdict ? classification(verdict) : "Provisional assessment";
}

export function finalNote(state: LogState) {
  if (!["done", "incomplete"].includes(state.status)) return;
  const last = state.events.findLast((e) => !emptyTurn(e));
  if (
    last?.type !== "note" ||
    last.actor !== "investigator" ||
    last.title !== "Investigator" ||
    inactive(last)
  )
    return;
  if (state.events.findLast((e) => e.actor === "user")?.intent === "question")
    return;
  return last;
}

export function logText(event: Event, t: Translate = english) {
  const { type, title, actor, intent } = event;
  if (type === "claim" || type === "question") {
    const prefix = /^Claim to check:\s*(?=\S)/iu;
    const text = title.replace(prefix, "");
    if (text !== title) return { role: t("Claim to check"), text };
  }
  const role =
    actor === "user"
      ? t("You") + (intent || type === "claim" ? " · " + t(label(event)) : "")
      : t(label(event));
  return { role, text: eventTitle(event, t) };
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

export function coverageRows(events: Event[], t: Translate): Row[][] {
  const docs = events.filter((e) => e.type === "source");
  const priorCase = (e: Event<"source">) => e.fromCase ?? e.sourceGroup;
  const cases = new Set(docs.map(priorCase).filter(Boolean));
  const { current: active, gaps } = assessHistory(events);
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
// Copy only the current assessment. Collapsed history is intentionally excluded.
export function reportText(state: ReportState, t: Translate = english) {
  const result = assessment(state.events);
  const { verdict, investigation } = result;
  state = { ...state, events: investigation };
  const byId = new Map(state.events.map((e) => [e.id, e]));
  const conclusion = verdict && reportSummary(verdict, state.title);
  const sections = [
    ...(conclusion
      ? [conclusion, t(classification(verdict)) + ": “" + state.title + "”"]
      : [t(classification(verdict)), state.title]),
    t(reportHeading(state, verdict)),
    ...coverageRows(investigation, t).map((group) =>
      group.map((pair) => pair.join(" ")).join(" · "),
    ),
  ];
  function line(event: Event) {
    const body: (string | boolean | undefined | null)[] =
      event === verdict
        ? [reportDetail(event)]
        : [event.title, event.detail !== event.title && event.detail];
    for (const id of event.links ?? []) {
      const item = byId.get(id);
      if (item) body.push(item.quote ?? eventTitle(item), sourceLink(item.url));
    }
    return body.filter(Boolean).join("\n");
  }
  sections.push(verdict ? line(verdict) : t("No current verdict."));
  const answer = finalNote(state);
  if (answer?.detail) sections.push(t("Investigator response"), answer.detail);

  for (const [heading, entries] of reportSections(result))
    if (entries.length)
      sections.push([t(heading), ...entries.map(line)].join("\n"));
  return sections.join("\n\n");
}
