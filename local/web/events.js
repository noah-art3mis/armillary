import { colourPaths } from "../../live/trail.js";
import { displayTime } from "./time.js";
import { partition } from "../history.js";
import { resolveReferences } from "../references.js";
import { icon } from "./icons.js";
const kinds = {
  claim: "Main claim",
  question: "Question",
  source: "Source",
  finding: "Finding",
  search: "Search",
  passage: "Evidence",
  observation: "Evidence",
  assertion: "Evidence",
  report: "Verdict",
};
export const isObservation = (event) =>
  ["observation", "passage"].includes(event?.type);
const secondary = new Set(["note", "search", "lead", "instruction", "stop"]);
export const label = (event) =>
  ({
    claim: "Claim",
    finding: event.relation === "context" ? "Context" : "Finding",
    message: event.intent === "question" ? "Question" : "Your message",
    note: event.actor === "reader" ? "Read source" : "Update",
    lead: "Possible next step",
    report: "Verdict",
    gap: "Open question",
  })[event.type] ?? event.type[0].toUpperCase() + event.type.slice(1);
export const emptyTurn = (e) =>
  e.type === "note" &&
  e.actor === "investigator" &&
  e.title === "Investigator" &&
  !e.detail?.trim();
export const visible = (e) =>
  e.type !== "execution" &&
  (!secondary.has(e.type) ||
    (e.type === "lead" && !extractedLink(e)) ||
    ["interrupted", "failed"].includes(e.status));

function branches(events) {
  const result = new Map();
  for (const e of events)
    result.set(
      e.id,
      e.type === "question" ? e.id : (result.get(e.parent) ?? events[0].id),
    );
  return result;
}
export function thread(events, id) {
  return branches(events).get(id);
}
export const extractedLink = (e) => e?.type === "lead" && e.actor === "reader";
// Match only whole administrative updates. Mixed or unfamiliar prose stays visible.
export function housekeeping(e) {
  if (
    e.type !== "note" ||
    e.actor !== "investigator" ||
    e.title !== "Investigator"
  )
    return false;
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

export function eventCard(e, ordinal, t) {
  const group = e.type === "lead" && !extractedLink(e) ? "Leads" : label(e);
  return {
    verdict: e.type === "report" ? e.classification : undefined,
    stance: e.relation === "context" ? "contextualizes" : e.relation,
    kind: kinds[e.type] ?? "Action",
    group,
    kindName: t(label(e)),
    groupName: t(group),
    indexStatus: group === "Leads" && !openLead(e) ? t(e.status) : undefined,
    label: t(label(e)),
    assessment: t(
      e.type === "report"
        ? e.classification
        : e.relation === "context"
          ? "contextualizes"
          : e.relation,
    ),
    code: number(ordinal),
    icon: () => icon(e.type, e.relation),
    summary: eventTitle(e, t),
    place: e.place ?? "",
    date: t(e.status) ?? displayTime(e.time) ?? "",
    inactive: ["outdated", "stopped"].includes(e.status) ? e.status : undefined,
  };
}

export function mapEvents(events, expanded, selected, t = (s) => s) {
  const { conversation, verdict } = partition(events);
  const nested = new Set(
    events
      .filter(
        (e) =>
          e.type === "assertion" && !["outdated", "stopped"].includes(e.status),
      )
      .flatMap((e) => e.links ?? []),
  );
  const followed = new Set(events.map((e) => e.parent));
  const branch = branches(events),
    nearest = new Map();
  const records = Object.create(null);
  let ordinal = 0;
  for (const e of events) {
    ordinal++;
    const parent =
      nearest.get(e.parent) ?? (e === events[0] ? undefined : events[0].id);
    if (
      parent &&
      (conversation.has(e.id) ||
        (e.type === "report" && e !== verdict) ||
        (e.type === "observation" &&
          nested.has(e.id) &&
          e.id !== selected &&
          !expanded.has(branch.get(e.id))) ||
        e.type === "execution" ||
        (extractedLink(e) &&
          e.id !== selected &&
          !followed.has(e.id) &&
          e.status !== "pursued") ||
        emptyTurn(e) ||
        (!visible(e) && !expanded.has(branch.get(e.id))))
    ) {
      nearest.set(e.id, parent);
      continue;
    }
    nearest.set(e.id, e.id);
    records[e.id] = {
      parent:
        e.type === "report"
          ? events[0].id
          : (e.type === "finding" && e.links?.find((id) => records[id])) ||
            parent,
      ...eventCard(e, ordinal, t),
    };
  }
  const index = new Map(events.map((e) => [e.id, e]));
  colourPaths(records, events[0]?.id, (_, id) => {
    const finding = index.get(id);
    return [nearest.get(finding.parent), ...(finding.links ?? [])];
  });
  for (const card of Object.values(records))
    card.edgeLabel = t(card.edgeStance) ?? card.assessment;
  return records;
}

export function sourceLink(value, local = false) {
  if (typeof value !== "string") return null;
  try {
    if (local)
      return value.startsWith("/") &&
        new URL(value, "http://local").origin === "http://local"
        ? value
        : null;
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}
export const openLead = (e) =>
  e.type === "lead" && e.status === "open" && !extractedLink(e);
export function impact(events, id) {
  const change = events.find((e) => e.id === id);
  if (change?.type !== "correction") return [];
  const affected = new Set([change.parent]),
    out = [];
  for (const e of events) {
    if (e === change) break;
    if (affected.has(e.parent) || e.links?.some((link) => affected.has(link)))
      affected.add(e.id);
    if (affected.has(e.id) && ["finding", "report"].includes(e.type))
      out.push(e.id);
  }
  return out;
}
export function connections(events, id) {
  const event = events.find((e) => e.id === id);
  const related = [];
  // Only link the captures when an extracted reference led to the same URL.
  const { conversation } = partition(events);
  const index = new Map(events.map((e) => [e.id, e]));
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
    if (conversation.has(e.id) || e.type === "execution" || extractedLink(e))
      continue;
    if (event.links?.includes(e.id))
      related.push({ id: e.id, label: "Evidence" });
    else if (e.links?.includes(id))
      related.push({ id: e.id, label: "Used in" });
    else if (e.id === event.parent)
      related.push({
        id: e.id,
        label:
          event.type === "correction"
            ? "Corrects"
            : e.type === "search"
              ? "Found via"
              : "From",
      });
    else if (e.parent === id)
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
