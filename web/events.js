import { investigatorUpdate } from "../domain/conversation.ts";
import { assessment } from "../projections/assessment.ts";
import { checksOrResolves } from "../domain/dependencies.ts";
import { affected } from "../domain/investigation.ts";
import {
  projectGraph,
  openLead,
  cardSemantics,
  sourceLink,
  extractedLink,
  emptyTurn,
} from "../projections/graph.ts";
import { colourPaths } from "../prototype/colour-paths.js";
import { displayTime } from "./time.ts";
import { resolveReferences } from "../domain/references.ts";
import { icon } from "./icons.ts";
export const label = (event) =>
  ({
    claim: "Claim",
    finding: "Finding",
    message: event.intent === "question" ? "Question" : "Your message",
    note: "Note",
    lead: "Possible next step",
    report: "Verdict",
    gap: "Open question",
  })[event.type] ?? event.type[0].toUpperCase() + event.type.slice(1);
export function qualifier(event) {
  if (event.type === "finding" && event.relation)
    return event.relation[0].toUpperCase() + event.relation.slice(1);
  if (event.type !== "note") return;
  if (event.actor === "reader") return "Read source";
  if (
    event.actor === "investigator" &&
    event.links?.length &&
    event.title &&
    !["Investigator", "Answer", "Earlier investigations"].includes(event.title)
  )
    return "Analysis";
  return "Update";
}

export function eventLabel(event, t) {
  const detail = qualifier(event);
  return [t(label(event)), detail && t(detail)].filter(Boolean).join(" · ");
}

// Match only whole administrative updates. Mixed or unfamiliar prose stays visible.
export function housekeeping(e) {
  if (!investigatorUpdate(e)) return false;
  const task =
    /^(?:(?:let me|i(?:'|’)ll|i will|now i can) )?(?:record (?:the |my )?findings|(?:fix|correct) (?:the )?citations(?: by quoting (?:the )?exact passages from (?:the )?saved sources)?|now filing the (?:advisory )?report(?: linked to the findings)?|i have the core record)$/i;
  return (
    !!e.detail?.trim() &&
    e.detail
      .trim()
      .replace(/[.!]$/, "")
      .split(/[.!]\s+/)
      .every((sentence) => task.test(sentence))
  );
}
// Prefix lengths keep the archived IDs intact when stepping over reader metadata.
export function replayStops(events) {
  const stops = [];
  for (const [i, e] of events.entries()) {
    if (i && (extractedLink(e) || emptyTurn(e) || housekeeping(e)))
      stops[stops.length - 1] = i + 1;
    else stops.push(i + 1);
  }
  return stops;
}
export function eventTitle(event, t = (s) => s) {
  if (
    event.type === "execution" ||
    (event.type === "note" &&
      ["Investigator", "Answer", "Earlier investigations"].includes(
        event.title,
      ))
  )
    return t(event.title);
  if (event.type === "source") {
    const url = sourceLink(event.title);
    if (!url) return event.title;
    const { hostname, pathname } = new URL(url);
    try {
      const name = decodeURIComponent(
        pathname.split("/").filter(Boolean).at(-1) ?? "",
      ).trim();
      return name ? name + " · " + hostname : hostname;
    } catch {
      return hostname;
    }
  }
  if (event.type !== "report") return event.title;
  const title = event.title.replace(
    /^advisory report(?: \((?:revised|updated)\))?:\s*(\S)/iu,
    (_, initial) => initial.toUpperCase(),
  );
  if (!event.classification) return title;
  const match = /^verdict:\s*(?:claim\s+)?(.+?)\s*[-–—:]\s*(\S.*)$/iu.exec(
    title,
  );
  if (match?.[1].toLowerCase() !== event.classification.toLowerCase())
    return title;
  return match[2].replace(/^\p{Ll}/u, (letter) => letter.toUpperCase());
}

export function eventCard(e, ordinal, t, semantics = cardSemantics(e)) {
  const group = e.type === "lead" ? "Leads" : label(e);
  const kind = e.type === "note" ? eventLabel(e, t) : t(label(e));
  return {
    ...semantics,
    group,
    kindName: kind,
    groupName: t(group),
    indexStatus: group === "Leads" && !openLead(e) ? t(e.status) : undefined,
    label: kind,
    assessment: t(
      e.type === "finding"
        ? qualifier(e)
        : (semantics.verdict ?? semantics.stance),
    ),
    code: number(ordinal),
    icon: () => icon(e.type, e.relation),
    summary: eventTitle(e, t),
    place: e.place ?? "",
    date: t(e.status) ?? displayTime(e.time) ?? "",
  };
}

export function mapEvents(
  events,
  expanded,
  selected,
  t = (s) => s,
  view = assessment(events),
) {
  const { records, nearest } = projectGraph(events, expanded, selected, view);
  for (const [i, e] of events.entries()) {
    const card = records[e.id];
    if (!card) continue;
    records[e.id] = eventCard(e, i + 1, t, card);
  }
  const { index } = view;
  colourPaths(records, events[0]?.id, (_, id) => {
    const finding = index.get(id);
    return [nearest.get(finding.parent), ...(finding.links ?? [])];
  });
  for (const card of Object.values(records))
    card.edgeLabel = t(card.edgeStance) ?? card.assessment;
  return records;
}

export function impact(events, id) {
  const change = events.find((e) => e.id === id);
  if (change?.type !== "correction") return [];
  const before = events.slice(0, events.indexOf(change));
  const ids = affected({ events: before }, change.parent);
  return before
    .filter((e) => ids.has(e.id) && ["finding", "report"].includes(e.type))
    .map((e) => e.id);
}
export function connections(events, id, view = assessment(events)) {
  const event = view.index.get(id);
  const related = [];
  if (investigatorUpdate(event)) return related;
  // Only link the captures when an extracted reference led to the same URL.
  const { conversation } = view;
  const { index } = view;
  const extracted = new Map();
  for (const link of events) {
    if (link.type !== "lead" || link.actor !== "reader" || !link.url) continue;
    if (!extracted.has(link.parent)) extracted.set(link.parent, new Set());
    extracted.get(link.parent).add(link.url);
  }
  for (const source of events) {
    if (source.type !== "source" || !source.url) continue;
    const request = index.get(source.parent);
    if (request?.url !== source.url) continue;
    const parent = index.get(request.parent);
    const citing =
      parent?.type === "lead" && parent.url === source.url
        ? index.get(parent.parent)
        : parent;
    if (citing?.type !== "source" || !extracted.get(citing.id)?.has(source.url))
      continue;
    if (citing.id === id) related.push({ id: source.id, label: "Cites" });
    if (source.id === id) related.push({ id: citing.id, label: "Cited by" });
  }
  for (const e of events) {
    if (
      conversation.has(e.id) ||
      investigatorUpdate(e) ||
      e.type === "execution" ||
      extractedLink(e)
    )
      continue;
    if (event.links?.includes(e.id))
      related.push({ id: e.id, label: "Evidence" });
    else if (e.links?.includes(id))
      related.push({ id: e.id, label: "Used in" });
    else if (
      e.id === event.parent ||
      checksOrResolves(event, (ref) => ref === e.id)
    )
      related.push({
        id: e.id,
        label:
          event.type === "correction"
            ? "Corrects"
            : e.type === "search"
              ? "Found via"
              : "From",
      });
    else if (e.parent === id || checksOrResolves(e, (ref) => ref === id))
      related.push({
        id: e.id,
        label: e.type === "correction" ? "Corrected by" : "Led to",
      });
  }
  return related;
}
export const number = (i) => String(i).padStart(2, "0");
export function references(events, text) {
  return resolveReferences(events, text).map((ref) => ref.id);
}
