import { previewText } from "./read-more.js";
import { eventTitle } from "./events.js";
import { investigatorUpdate } from "../domain/conversation.js";
import { node, disclosure } from "./dom.js";
import { classification, finalNote } from "./report-content.js";
import { logText, journal } from "./journal.js";
import { reportBody } from "./report-markdown.js";
import { annotateAnswer } from "./answer-links.js";
import { isObservation } from "../domain/premises.js";
import { english } from "./language.js";
import { assessment } from "../projections/assessment.js";
import { displayTime } from "./time.js";
import { failureText } from "./transport.js";

function logEntry(
  { event: e, sources, leads, errors },
  { chip, citation, openReport, answer, verdict, conversation, events, t },
) {
  const article = node("article");
  article.className = "entry journal-item";
  article.dataset.event = e.id;
  if (e === verdict) article.dataset.verdict = classification(verdict);
  const { role, text } = logText(e, t);
  const chat = conversation.has(e.id);
  const reply =
    chat &&
    ((e.type === "note" && conversation.has(e.parent)) || e.type === "report");
  const update = investigatorUpdate(e) && e.detail;
  const title = chip(e.id, update || text);
  if (update) article.classList.add("progress-note");
  const status =
    e.status === "complete"
      ? null
      : e.status === "pending"
        ? "In progress"
        : e.status;
  const meta = node("small");
  title.querySelector("svg")?.remove();
  meta.append(
    [
      "#" + title.dataset.number,
      reply
        ? t("Answer")
        : errors
          ? t("Update")
          : e.type === "report" && e !== verdict
            ? t("Previous verdict")
            : role,
      t(status),
    ]
      .filter(Boolean)
      .join(" · "),
  );
  article.append(meta);
  if (errors) {
    const failures = disclosure(t("View errors"));
    article.removeAttribute("data-event");
    for (const error of errors) {
      const line = node("div");
      line.dataset.event = error.id;
      line.append(
        node(
          "small",
          "#" + chip(error.id).dataset.number + " · " + t("Tool error"),
        ),
        node("p", eventTitle(error, t)),
        node("p", error.detail),
      );
      failures.append(line);
    }
    article.append(
      node(
        "p",
        t(
          "Some actions failed. The investigator kept the evidence collected so far.",
        ),
      ),
      failures,
    );
    return article;
  }
  if (!chat && e !== answer) article.append(title);
  if (chat && (e.type === "note" || e.type === "report")) {
    const body = reportBody(e.detail || text);
    annotateAnswer(body, events, citation);
    article.append(body);
  } else if (chat) article.append(node("p", update || text));
  else if (e === answer || e === verdict) {
    const link = node(
      "button",
      verdict ? t("Open report") : t("Open provisional report"),
    );
    link.className = "report-link control compact primary";
    link.type = "button";
    link.onclick = openReport;
    article.append(link);
  } else if (e.query || e.type === "search") {
    const summary = disclosure(
      e.type === "search" ? t("Search details") : t("Lookup details"),
    );
    summary.append(node("code", e.query));
    if (e.excludedByDate)
      summary.append(
        node("p", t("Excluded by date") + " · " + e.excludedByDate),
      );
    if (e.status === "complete" || e.status === "failed")
      summary.append(node("p", e.detail));
    article.append(summary);
  } else if (isObservation(e)) {
    article.append(node("blockquote", e.quote));
  } else if (
    !update &&
    e.type !== "source" &&
    e.detail !== e.title &&
    e.detail !== e.url
  ) {
    if (e.detail) article.append(node("p", e.detail));
  }
  if (e.dateWarning) article.append(node("small", t(e.dateWarning)));
  const refs = new Set([...(e.links ?? []), ...sources.map((s) => s.id)]);
  if (
    [
      "message",
      "correction",
      "instruction",
      "stop",
      "passage",
      "observation",
    ].includes(e.type) &&
    e.parent
  )
    refs.add(e.parent);
  for (const ref of e.references ?? []) refs.add(ref.id);
  for (const id of refs) if (conversation.has(id)) refs.delete(id);
  if (refs.size) {
    const links = node("span");
    links.append(...Array.from(refs, (id) => citation(id)));
    article.append(links);
  }
  if (leads.length) {
    const more = disclosure(t("Links from this source"));
    for (const lead of leads) {
      const line = node("div");
      line.append(chip(lead.id));
      more.append(line);
    }
    article.append(more);
  }
  return article;
}

// Hidden drawers have no scroll geometry. Keep the reader's position across
// hidden updates and apply it once the log has a viewport again.
export function installLog(container) {
  let offset = null;
  let cleanup = [];
  const reading = new Set();
  function remember() {
    if (!container.clientHeight) return;
    const top = container.scrollTop;
    offset =
      Math.ceil(top + container.clientHeight) >= container.scrollHeight
        ? null
        : top;
  }
  function restore() {
    if (container.clientHeight)
      container.scrollTop = offset ?? container.scrollHeight;
  }
  container.addEventListener("scroll", remember);
  new ResizeObserver(restore).observe(container);
  return (state, options) => {
    if (container.dataset.case !== state.id) {
      offset = null;
      reading.clear();
    } else remember();
    for (const dispose of cleanup) dispose();
    renderLog(container, state, options);
    cleanup = Array.from(
      container.querySelectorAll(
        "article > :is(p,blockquote,.chip,.report-body)",
      ),
      (text) => {
        const wrap = node("div");
        wrap.className = "excerpt-wrap";
        text.before(wrap);
        wrap.append(text);
        text.classList.add("excerpt");
        const id = wrap.closest("article").dataset.event;
        return previewText(
          text,
          options.t,
          wrap,
          reading,
          id + "-" + text.tagName,
        );
      },
    );
    restore();
  };
}

export function renderLog(
  container,
  state,
  { chip, citation, openReport, t = english, view = assessment(state.events) },
) {
  const { verdict, conversation, investigation } = view;
  const handlers = {
    t,
    events: state.events,
    conversation,
    chip,
    citation,
    openReport,
    answer: finalNote({ ...state, events: investigation }),
    verdict,
  };
  const sameCase = container.dataset.case === state.id;
  const expanded = new Set();
  if (sameCase)
    for (const detail of container.querySelectorAll("details[open]"))
      expanded.add(detail.closest("article").dataset.event);
  const rows = journal(state.events, view).map((entry) => {
    const row = logEntry(entry, handlers);
    if (expanded.has(row.dataset.event))
      for (const detail of row.querySelectorAll("details")) detail.open = true;
    return row;
  });
  for (const failure of state.failures ?? []) {
    const row = node("article");
    row.className = "journal-item entry";
    row.dataset.event = failure.incidentId;
    row.append(
      node("small", displayTime(failure.at)),
      node("p", failureText(failure, t)),
      node("code", failure.incidentId),
    );
    rows.push(row);
  }
  container.dataset.case = state.id;
  container.replaceChildren(...rows);
}
