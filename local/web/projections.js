import { activeAssertions, knowledge } from "../knowledge.js";
import { assessment } from "./journal.js";
import { eventTitle, eventCard, isObservation } from "./events.js";
import { colourPaths } from "../../live/trail.js";

const $ = (id) => document.getElementById(id);

function el(tag, text, className) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (className) item.className = className;
  return item;
}

function term(key, t) {
  const name =
    key === "comparisonPeriod"
      ? "Comparison period"
      : key[0].toUpperCase() + key.slice(1);
  return t(name);
}

export function qualifiers(event, t) {
  const body = document.createDocumentFragment();
  if (event.type === "assertion")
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
      el(
        "strong",
        [term(check.role, t), term(check.status, t), check.value]
          .filter(Boolean)
          .join(" · "),
      ),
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

function frameFields(event, t) {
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

function references(items, link) {
  const row = el("div", null, "premises");
  for (const item of items) row.append(link(item));
  return row;
}

// The canvas needs a tree. Place shared premises once, beneath the first
// conclusion that cites them. Connections retains every other citation.
export function evidenceCards(events, t = (s) => s) {
  const { verdict, findings, unresolved, investigation } = assessment(events);
  const root = verdict ?? events[0];
  const index = new Map(events.map((e) => [e.id, e]));
  const observations = investigation.filter(
    (e) => isObservation(e) && !["outdated", "stopped"].includes(e.status),
  );
  const sources = new Set(
    observations
      .map((e) => index.get(e.parent))
      .filter((e) => e?.type === "source"),
  );
  const rows = [
    root,
    ...findings,
    ...unresolved.filter((e) => e.type === "gap"),
    ...activeAssertions(events),
    ...observations,
    ...sources,
  ];
  const ordinal = new Map(events.map((e, i) => [e.id, i + 1]));
  const cards = Object.create(null);
  const parents = new Map();
  for (const e of rows) cards[e.id] = eventCard(e, ordinal.get(e.id), t);
  // Allocate shared premises to the verdict's branch before detached findings.
  const ordered = new Set([root]);
  for (const item of ordered) {
    for (const id of item.links ?? [])
      if (cards[id]) ordered.add(index.get(id));
  }
  for (const e of rows) ordered.add(e);
  for (const e of ordered) {
    if (e.type === "source") continue;
    const premises = isObservation(e) ? [e.parent] : (e.links ?? []);
    for (const id of premises) if (!parents.has(id)) parents.set(id, e.id);
  }
  // Collect stances along *every* evidence path before choosing layout
  // parents. Two findings may disagree about a single observation.
  colourPaths(cards, root.id, (_, id) => {
    const cited = new Set();
    const pending = [...(index.get(id).links ?? [])];
    while (pending.length) {
      const next = pending.pop();
      if (cited.has(next) || !cards[next]) continue;
      const item = index.get(next);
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
    card.edgeLabel = t(card.edgeStance) ?? card.assessment;
  }
  return cards;
}

function knowledgeView({ t, link, assertions, entities, matches }) {
  const list = el("div", null, "knowledge-index");
  if (!assertions.length)
    list.append(el("p", t("No assertions recorded yet.")));
  function section(title, items, row) {
    if (!items.length) return;
    list.append(el("h4", t(title)));
    for (const item of items) {
      const line = el("div");
      line.append(...row(item));
      list.append(line);
    }
  }
  const comparisons = {
    candidate: "Possible match",
    duplicate: "Possible repetition",
    conflict: "Possible conflict",
  };
  section("Compare assertions", matches, (m) => [
    el("span", t(comparisons[m.kind])),
    references([m.left, m.right], link),
  ]);
  section("Mentions", entities, (e) => [
    el("small", term(e.role, t)),
    el("span", e.label),
    references(e.assertions, link),
  ]);
  section("Assertions", assertions, (e) => [
    el("small", term(e.frame, t)),
    el("span", e.title),
    link(e.id),
  ]);
  return list;
}

export function knowledgeDialog(onInspect) {
  const dialog = $("knowledge-view");
  const content = $("projection");
  function draw(state, t, number) {
    const byId = new Map(state.events.map((e) => [e.id, e]));
    function link(id) {
      const event = byId.get(id);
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
    const top = content.scrollTop;
    $("knowledge-title").textContent = state.title;
    content.replaceChildren(knowledgeView({ ...knowledge(state), t, link }));
    content.scrollTop = top;
  }
  $("close-knowledge").onclick = () => dialog.close();
  return {
    show(state, t, number) {
      draw(state, t, number);
      content.scrollTop = 0;
      dialog.showModal();
    },
    update(state, t, number) {
      if (dialog.open) draw(state, t, number);
    },
  };
}
