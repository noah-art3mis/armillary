import { classifications } from "../../classifications.js";
import { annotateAnswer } from "./answer-links.js";
import { reportBody } from "./report-markdown.js";
import { emptyTurn, label, sourceLink } from "./events.js";

export function journal(events, activity = false) {
  const entries = [],
    byId = new Map();
  const errors = activity ? [] : events.filter((e) => e.type === "execution");
  for (const event of events) {
    if (!activity && event.type === "execution") {
      if (event === errors.at(-1)) entries.push({ event, errors });
      continue;
    }
    if (emptyTurn(event)) continue;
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
      const row = { event, sources: [], leads: [] };
      entries.push(row);
      byId.set(event.id, row);
    }
  }
  return entries;
}
const inactive = (e) => ["stopped", "outdated"].includes(e.status);
export function assessment(events) {
  const active = events.filter((e) => !inactive(e));
  const findings = active.filter((e) => e.type === "finding");
  const answered = new Set(
    findings
      .filter((e) => e.relation !== "insufficient" && e.relation !== "context")
      .map((e) => e.parent),
  );
  const verdict = active.findLast((e) => e.type === "report");
  return {
    findings,
    verdict,
    previous: events.filter((e) => e.type === "report" && e !== verdict),
    unresolved: active.filter(
      (e) => e.type === "gap" || (e.type === "question" && !answered.has(e.id)),
    ),
    leads: active.filter((e) => e.type === "lead" && e.status === "open"),
  };
}

export function outcome({ status, events }) {
  if (status === "incomplete") return "Incomplete investigation";
  if (status !== "done") return status;
  return assessment(events).verdict?.title || "Provisional assessment";
}

function el(tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}
function disclosure(title) {
  const details = el("details");
  details.append(el("summary", title));
  return details;
}

function finalNote(state) {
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

export function logText(event) {
  const { type, title, actor, intent } = event;
  if (type === "claim" || type === "question") {
    const prefix = /^Claim to check:\s*(?=\S)/iu;
    const text = title.replace(prefix, "");
    if (text !== title) return { role: "Claim to check", text };
  }
  if (type === "note" && actor === "reader")
    return { role: "Read source", text: title };
  const role =
    actor === "user"
      ? "You" + (intent || type === "claim" ? " · " + label(event) : "")
      : label(event);
  return { role, text: title };
}

function logEntry(
  { event: e, sources, leads, errors },
  { chip, citation, openReport, openActivity, answer, verdict },
) {
  const article = el("article");
  article.className = "entry journal-item";
  article.dataset.event = e.id;
  const { role, text } = logText(e);
  const title = chip(e.id, text);
  const status =
    e.status === "complete"
      ? null
      : e.status === "pending"
        ? "In progress"
        : e.status;
  const meta = el("small");
  meta.append(
    title.querySelector("svg"),
    [
      "#" + title.dataset.number,
      errors ? "Update" : e.type === "execution" ? "Tool error" : role,
      status,
    ]
      .filter(Boolean)
      .join(" · "),
  );
  article.append(meta);
  if (errors) {
    const button = el("button", "View errors");
    button.className = "control compact";
    button.type = "button";
    button.onclick = () => openActivity(e.id);
    article.append(
      el(
        "p",
        "Some actions failed. The investigator kept the evidence collected so far.",
      ),
      button,
    );
    return article;
  }
  if (e.type === "execution") {
    article.append(el("p", text), el("p", e.detail));
    return article;
  }
  if (e !== answer) article.append(title);
  if (e === answer || e === verdict) {
    const link = el(
      "button",
      verdict ? "Open report" : "Open provisional report",
    );
    link.className = "report-link control compact primary";
    link.type = "button";
    link.onclick = openReport;
    article.append(link);
  } else if (e.query || e.type === "search") {
    const summary = disclosure(
      e.type === "search" ? "Search details" : "Lookup details",
    );
    summary.append(el("code", e.query));
    if (e.status === "complete" || e.status === "failed")
      summary.append(el("p", e.detail));
    article.append(summary);
  } else if (e.type === "passage") {
    article.append(el("blockquote", e.quote));
  } else if (
    e.type !== "source" &&
    e.detail !== e.title &&
    e.detail !== e.url
  ) {
    if (
      e.detail &&
      ["question", "lead", "gap"].includes(e.type) &&
      e.actor !== "reader"
    ) {
      const more = disclosure(
        e.type === "question" ? "Question details" : "Details",
      );
      more.append(el("p", e.detail));
      article.append(more);
    } else if (e.detail) article.append(el("p", e.detail));
  }
  const refs = new Set([...(e.links ?? []), ...sources.map((s) => s.id)]);
  if (
    ["message", "correction", "instruction", "stop", "passage"].includes(
      e.type,
    ) &&
    e.parent
  )
    refs.add(e.parent);
  for (const ref of e.references ?? []) refs.add(ref.id);
  if (refs.size) {
    const links = el("span");
    links.append(...Array.from(refs, (id) => citation(id)));
    article.append(links);
  }
  if (leads.length) {
    const more = disclosure("Links from this source");
    for (const lead of leads) {
      const line = el("div");
      line.append(chip(lead.id));
      more.append(line);
    }
    article.append(more);
  }
  return article;
}

export function renderLog(
  container,
  state,
  { chip, citation, openReport, openActivity, activity = false },
) {
  const handlers = {
    chip,
    citation,
    openReport,
    openActivity,
    answer: finalNote(state),
    verdict: assessment(state.events).verdict,
  };
  const sameCase = container.dataset.case === state.id;
  const top = container.scrollTop;
  const follow =
    !sameCase ||
    Math.ceil(top + container.clientHeight) >= container.scrollHeight;
  const expanded = new Set();
  if (sameCase)
    for (const detail of container.querySelectorAll(
      "details[open]:not([data-auto])",
    ))
      expanded.add(detail.closest("article").dataset.event);
  const rows = journal(state.events, activity).map((entry) => {
    const row = logEntry(entry, handlers);
    const manual = expanded.has(entry.event.id);
    for (const detail of row.querySelectorAll("details")) {
      detail.open = activity || manual;
      detail.toggleAttribute("data-auto", activity && !manual);
    }
    return row;
  });
  container.dataset.case = state.id;
  container.replaceChildren(...rows);
  container.scrollTop = follow ? container.scrollHeight : top;
}

function classification(verdict) {
  return (
    verdict?.classification ??
    (classifications.includes(verdict?.title) ? verdict.title : "Unclassified")
  );
}
function reportHeading(state, verdict) {
  if (state.status === "incomplete") return "Incomplete investigation";
  return verdict && state.status === "done"
    ? "Proposed verdict"
    : "Provisional assessment";
}

export function renderReport(container, state, { chip }) {
  const { verdict, findings, unresolved, leads, previous } = assessment(
    state.events,
  );
  const byId = new Map(state.events.map((e) => [e.id, e]));
  const report = el("div");
  report.className = "journal-report";
  container
    .closest("dialog")
    .querySelector("#report-classification").textContent =
    classification(verdict);
  const jump = (id, result) => {
    const button = chip(id, result);
    button.addEventListener(
      "click",
      () => container.closest("dialog")?.close(),
      { capture: true },
    );
    return button;
  };
  function answerBody(text) {
    const body = reportBody(text);
    annotateAnswer(body, state.events, jump);
    return body;
  }
  function addEvidence(parent, e) {
    const line = el("p");
    line.append(el("strong", e.title), " ", jump(e.id));
    parent.append(line);
    if (e.detail && e.detail !== e.title)
      parent.append(
        e.actor === "user"
          ? el("p", e.detail)
          : e === verdict
            ? answerBody(e.detail)
            : reportBody(e.detail),
      );
    for (const id of e.links ?? []) {
      const evidence = byId.get(id);
      if (!evidence) continue;
      parent.append(el("span", evidence.title), " ", jump(id));
      if (evidence.type === "passage") {
        const source = byId.get(evidence.parent);
        if (source)
          parent.append(" ", el("span", source.title), " ", jump(source.id));
        const url = sourceLink(evidence.url);
        if (url) {
          const a = el("a", "Open publisher");
          a.href = url;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          parent.append(a);
        }
      }
    }
  }
  report.append(el("small", reportHeading(state, verdict)));
  if (verdict) addEvidence(report, verdict);
  else
    report.append(
      el(
        "p",
        previous.length
          ? "The earlier assessment needs review."
          : state.status === "incomplete"
            ? "No report was accepted for this investigation."
            : "No verdict has been proposed yet.",
      ),
    );
  const answer = finalNote(state);
  if (answer)
    report.append(el("h4", "Investigator response"), answerBody(answer.detail));
  const corrections = state.events.filter(
    (e) => e.type === "correction" && !inactive(e),
  );
  for (const [title, entries] of [
    ["Corrections", corrections],
    ["Findings and evidence", findings],
    ["Open questions", unresolved],
    ["Possible next steps", leads.filter((e) => e.actor !== "reader")],
  ]) {
    if (!entries.length) continue;
    const group = el("section");
    group.append(el("h4", title));
    for (const item of entries) addEvidence(group, item);
    report.append(group);
  }
  if (previous.length) {
    const history = disclosure("Earlier assessments");
    history.open = !!container.querySelector("details[open]");
    for (const old of previous) addEvidence(history, old);
    report.append(history);
  }
  container.replaceChildren(report);
}

// Copy only the current assessment. Collapsed history is intentionally excluded.
export function reportText(state) {
  const { findings, verdict, unresolved, leads } = assessment(state.events);
  const byId = new Map(state.events.map((e) => [e.id, e]));
  const sections = [
    classification(verdict),
    state.title,
    reportHeading(state, verdict),
  ];
  function line(event) {
    const body = [event.title, event.detail !== event.title && event.detail];
    for (const id of event.links ?? []) {
      const item = byId.get(id);
      if (item) body.push(item.quote ?? item.title, sourceLink(item.url));
    }
    return body.filter(Boolean).join("\n");
  }
  sections.push(verdict ? line(verdict) : "No current verdict.");
  const answer = finalNote(state);
  if (answer) sections.push("Investigator response", answer.detail);
  for (const [heading, entries] of [
    [
      "Corrections",
      state.events.filter((e) => e.type === "correction" && !inactive(e)),
    ],
    ["Findings and evidence", findings],
    ["Open questions", unresolved],
    ["Possible next steps", leads.filter((e) => e.actor !== "reader")],
  ])
    if (entries.length)
      sections.push([heading, ...entries.map(line)].join("\n"));
  return sections.join("\n\n");
}
