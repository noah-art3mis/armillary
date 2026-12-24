import { element as $ } from "./elements.ts";
import type { InvestigationEvent } from "../domain/events.ts";
import type { View } from "./workbench.ts";
import type { Translate } from "./panel-search.ts";
import type { Workbench } from "./workbench.ts";
import type { Card } from "./events.ts";
import type { Assertion } from "../domain/events.ts";
import type { InspectorItem } from "./inspector.ts";
import { isObservation } from "../domain/premises.ts";
import { checkLabel, term } from "./check-target.ts";
import { sourcedAssertions, knowledge } from "../domain/knowledge.ts";
import { assessment } from "../projections/assessment.ts";
import { eventTitle, eventCard } from "./events.ts";
import { colourPaths } from "../prototype/colour-paths.js";

type Assessment = ReturnType<typeof assessment>;
type Row = {
  label: string;
  text: string;
  ids: string[];
  fields?: (string | undefined)[];
};

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string | null,
  className?: string,
) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (className) item.className = className;
  return item;
}

export function qualifiers(
  event: InspectorItem,
  t: Translate,
  byId: Workbench["byId"],
) {
  const body = document.createDocumentFragment();
  if (event.type === "assertion" && event.frame !== undefined)
    body.append(
      el("strong", term(event.frame, t), "frame-name"),
      frameFields(event, t),
    );
  for (const scope of event.scopes ?? [])
    body.append(
      el("strong", scope.title + " · " + term(scope.frame, t), "frame-name"),
      frameFields(scope, t),
    );
  for (const check of event.checks ?? []) {
    const note = el("div", null, "frame-check");
    note.append(
      el("strong", checkLabel(check, byId, t)),
      el("div", check.reason),
    );
    body.append(note);
  }
  if (event.type === "gap" && event.role)
    body.append(el("strong", term(event.role, t), "frame-name"));
  if (event.type === "gap" && event.material)
    body.append(el("small", t("Could change the verdict")));
  return body;
}

function frameFields(event: Assertion, t: Translate) {
  const fields = el("dl", null, "frame-fields");
  for (const [key, value] of Object.entries(event.roles)) {
    fields.append(el("dt", term(key, t)), el("dd", value));
  }
  if (event.missing.length)
    fields.append(
      el("dt", t("Missing information")),
      el("dd", event.missing.map((role) => term(role, t)).join(", ")),
    );
  return fields;
}

function references(items: string[], link: (id: string) => HTMLElement) {
  const row = el("div", null, "premises");
  for (const item of items) row.append(link(item));
  return row;
}

// The canvas needs a tree. Place shared premises once, beneath the first
// conclusion that cites them. Connections retains every other citation.
export function evidenceCards(
  events: InvestigationEvent[],
  t: Translate = (s) => s,
  view = assessment(events),
) {
  const { verdict, findings, unresolved, current } = view;
  const root = verdict ?? events[0];
  const { index } = view;
  const observations = current.filter(isObservation);
  const sources = new Set(
    observations
      .map((e) => index.get(e.parent))
      .filter((e) => e?.type === "source"),
  );
  const rows = [
    root,
    ...findings,
    ...unresolved.filter((e) => e.type === "gap"),
    ...sourcedAssertions(current),
    ...observations,
    ...sources,
  ];
  const ordinal = new Map(events.map((e, i) => [e.id, i + 1]));
  const cards: Record<string, Card> = Object.create(null);
  const parents = new Map<string, string>();
  for (const e of rows) cards[e.id] = eventCard(e, ordinal.get(e.id)!, t);
  // Allocate shared premises to the verdict's branch before detached findings.
  const ordered = new Set([root]);
  for (const item of ordered) {
    for (const id of item.links ?? [])
      if (cards[id]) ordered.add(index.get(id)!);
  }
  for (const e of rows) ordered.add(e);
  for (const e of ordered) {
    if (e.type === "source") continue;
    const premises = isObservation(e) ? [e.parent] : (e.links ?? []);
    for (const id of premises) if (!parents.has(id)) parents.set(id, e.id);
  }
  // Collect stances along *every* evidence path before choosing layout
  // parents. Two findings may disagree about a single observation.
  colourPaths(cards, root.id, (_: Card, id: string) => {
    const cited = new Set<string>();
    const pending = [...(index.get(id)!.links ?? [])];
    while (pending.length) {
      const next = pending.pop()!;
      if (cited.has(next) || !cards[next]) continue;
      const item = index.get(next)!;
      if (item.type !== "finding") cited.add(next);
      if (isObservation(item)) pending.push(item.parent);
      else if (item.type === "assertion") pending.push(...item.links);
    }
    return cited;
  });
  for (const [id, card] of Object.entries(cards)) {
    if (id === root.id) continue;
    const parent = parents.get(id);
    card.parent = parent ?? root.id;
    card.detached = Boolean(verdict && !parent);
    card.edgeLabel =
      card.edgeStance === undefined ? card.assessment : t(card.edgeStance);
  }
  return cards;
}

function categories(state: View, t: Translate, view: Assessment) {
  const { assertions, entities, matches } = knowledge(state, view);
  const { current, findings, unresolved } = view;
  const documents = current.filter((e) => e.type === "source");
  const comparisons: Record<string, string> = {
    candidate: "Possible match",
    duplicate: "Possible repetition",
    conflict: "Possible conflict",
  };
  const byId = view.index;
  const item = (e: InvestigationEvent) => ({
    label: e.frame ? term(e.frame, t) : t("Source"),
    text: eventTitle(e, t),
    ids: [e.id],
    fields: [e.url, ...Object.values(e.roles ?? {})],
  });
  const names = new Set([
    "subject",
    "object",
    "speaker",
    "participants",
    "location",
  ]);
  const groups: [string, Row[]][] = [
    [
      "Entities",
      entities
        .filter((e) => names.has(e.role))
        .map((e) => ({
          label: term(e.role, t),
          text: e.label,
          ids: e.assertions,
        })),
    ],
    ["Events", assertions.filter((e) => e.frame === "event").map(item)],
    ["Documents", documents.map(item)],
    ["Assertions", assertions.filter((e) => e.frame !== "event").map(item)],
    ["Findings", findings.map((e) => ({ ...item(e), label: t("Finding") }))],
    [
      "Gaps",
      unresolved
        .filter((e) => e.type === "gap")
        .map((e) => ({ ...item(e), label: t("Gap") })),
    ],
    [
      "Mentions",
      entities
        .filter((e) => !names.has(e.role))
        .map((e) => ({
          label: term(e.role, t),
          text: e.label,
          ids: e.assertions,
        })),
    ],
    [
      "Compare assertions",
      matches.map((m) => ({
        label: t(comparisons[m.kind]),
        text: [m.left, m.right].map((id) => byId.get(id)!.title).join(" · "),
        ids: [m.left, m.right],
      })),
    ],
  ];
  return groups.filter(([, rows]) => rows.length);
}

export function knowledgeDialog(onInspect: (id: string) => void) {
  const dialog = $<HTMLDialogElement>("knowledge-view");
  const content = $("projection");
  const query = $<HTMLInputElement>("browse-query"),
    tabs = $("browse-tabs");
  let category = "All";
  function draw(
    state: View,
    t: Translate,
    number: Map<string, string>,
    view: Assessment,
  ) {
    const byId = view.index;
    const groups = categories(state, t, view);
    function link(id: string) {
      const event = byId.get(id)!;
      const code = "#" + number.get(id);
      const button = el("button", code, "chip");
      button.type = "button";
      button.dataset.premise = id;
      button.title = eventTitle(event, t);
      button.setAttribute("aria-label", code + " " + button.title);
      button.onclick = () => {
        dialog.close();
        onInspect(id);
      };
      return button;
    }
    $("knowledge-title").textContent = state.title;
    if (!groups.some(([key]) => key === category)) category = "All";
    function filter() {
      const needle = query.value.trim().toLocaleLowerCase();
      const list = el("div", null, "knowledge-index");
      let total = 0;
      for (const [key, rows] of groups) {
        const visible = rows.filter(({ text, label, ids, fields = [] }) =>
          [text, label, ...fields, ...ids.map((id) => "#" + number.get(id))]
            .join(" ")
            .toLocaleLowerCase()
            .includes(needle),
        );
        total += visible.length;
        count(key, visible.length);
        if (!visible.length || (category !== "All" && category !== key))
          continue;
        if (category === "All") list.append(el("h4", t(key)));
        for (const { text, label, ids } of visible) {
          const line = el("div");
          line.append(
            el("small", label),
            el("span", text),
            references(ids, link),
          );
          list.append(line);
        }
      }
      count("All", total);
      if (!list.children.length) list.append(el("p", t("No matches")));
      content.replaceChildren(list);
      content.scrollTop = 0;
    }
    const buttons = new Map<string, HTMLButtonElement>();
    function count(key: string, n: number) {
      const button = buttons.get(key)!;
      button.textContent = t(key) + " · " + n;
      button.setAttribute("aria-pressed", String(category === key));
    }
    for (const key of ["All", ...groups.map(([key]) => key)]) {
      const button = el("button", null, "control compact");
      button.dataset.category = key;
      button.onclick = () => {
        category = key;
        filter();
      };
      buttons.set(key, button);
    }
    tabs.replaceChildren(...buttons.values());
    query.oninput = filter;
    const top = content.scrollTop;
    filter();
    content.scrollTop = top;
  }
  $("close-knowledge").onclick = () => dialog.close();
  return {
    show(
      state: View,
      t: Translate,
      number: Map<string, string>,
      view: Assessment,
    ) {
      category = "All";
      query.value = "";
      draw(state, t, number, view);
      content.scrollTop = 0;
      dialog.showModal();
      query.focus();
    },
    update(
      state: View,
      t: Translate,
      number: Map<string, string>,
      view: Assessment,
    ) {
      if (dialog.open) draw(state, t, number, view);
    },
  };
}
