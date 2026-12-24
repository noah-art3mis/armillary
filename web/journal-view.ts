import { mount, unmount } from "svelte";
import Report from "./Report.svelte";
import {
  journal,
  logText,
  type Entry,
  type Translate,
  type LogState,
  type ReportState,
} from "./journal.ts";
import { isObservation } from "../domain/premises.ts";
import { investigatorUpdate } from "../domain/conversation.ts";
import { assessment } from "../projections/assessment.ts";
import {
  classification,
  finalNote,
  reportModel,
  coverageRows,
} from "./report-content.ts";
import type { InvestigationEvent as Event } from "../domain/events.ts";
import type { costSummary } from "./costs.js";
import { displayTime } from "./time.ts";
import { failureText } from "./transport.ts";
import { english } from "./language.js";
import { annotateAnswer } from "./answer-links.js";
import { reportBody } from "./report-markdown.js";

type LogOptions = {
  chip: (id: string, title?: string) => HTMLButtonElement;
  citation: (id: string) => HTMLButtonElement;
  openReport: () => void;
  openActivity?: (id: string) => void;
  activity?: boolean;
  view?: ReturnType<typeof assessment>;
  t?: Translate;
};
type Handlers = LogOptions & {
  t: Translate;
  events: Event[];
  conversation: Set<string>;
  answer?: Event;
  verdict?: Event;
};
function el<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}
function disclosure(title: string) {
  const details = el("details");
  details.append(el("summary", title));
  return details;
}

function logEntry(
  { event: e, sources, leads, errors }: Entry,
  {
    chip,
    citation,
    openReport,
    openActivity,
    answer,
    verdict,
    conversation,
    events,
    t,
  }: Handlers,
) {
  const article = el("article");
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
  const meta = el("small");
  meta.append(
    title.querySelector("svg")!,
    [
      "#" + title.dataset.number,
      reply
        ? t("Answer")
        : errors
          ? t("Update")
          : e.type === "execution"
            ? t("Tool error")
            : e.type === "report" && e !== verdict
              ? t("Previous verdict")
              : role,
      status && t(status),
    ]
      .filter(Boolean)
      .join(" · "),
  );
  article.append(meta);
  if (errors) {
    const button = el("button", t("View errors"));
    button.className = "control compact";
    button.type = "button";
    button.onclick = () => openActivity?.(e.id);
    article.append(
      el(
        "p",
        t(
          "Some actions failed. The investigator kept the evidence collected so far.",
        ),
      ),
      button,
    );
    return article;
  }
  if (e.type === "execution") {
    article.append(el("p", text), el("p", e.detail));
    return article;
  }
  if (!chat && e !== answer) article.append(title);
  if (chat && (e.type === "note" || e.type === "report")) {
    const body = reportBody(e.detail || text);
    annotateAnswer(body, events, citation);
    article.append(body);
  } else if (chat) article.append(el("p", update || text));
  else if (e === answer || e === verdict) {
    const link = el(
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
    summary.append(el("code", e.query));
    if (e.excludedByDate)
      summary.append(el("p", t("Excluded by date") + " · " + e.excludedByDate));
    if (e.status === "complete" || e.status === "failed")
      summary.append(el("p", e.detail));
    article.append(summary);
  } else if (isObservation(e)) {
    article.append(el("blockquote", e.quote));
  } else if (
    !update &&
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
        e.type === "question" ? t("Question details") : t("Details"),
      );
      more.append(el("p", e.detail));
      article.append(more);
    } else if (e.detail) article.append(el("p", e.detail));
  }
  if (e.dateWarning) article.append(el("small", t(e.dateWarning)));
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
    const links = el("span");
    links.append(...Array.from(refs, (id) => citation(id)));
    article.append(links);
  }
  if (leads.length) {
    const more = disclosure(t("Links from this source"));
    for (const lead of leads) {
      const line = el("div");
      line.append(chip(lead.id));
      more.append(line);
    }
    article.append(more);
  }
  return article;
}

// Hidden drawers have no scroll geometry. Keep the reader's position across
// hidden updates and apply it once the log has a viewport again.
export function installLog(container: HTMLElement) {
  let offset: number | null = null;
  let restored: number | undefined;
  const atEnd = (top: number) =>
    Math.ceil(top + container.clientHeight) >= container.scrollHeight;
  function remember() {
    if (!container.clientHeight) return;
    const top = container.scrollTop;
    // A programmatic scroll may arrive after the tabs have resized the log.
    // Only the reader moving away from the restored position cancels follow.
    if (top === restored) return;
    restored = undefined;
    offset = atEnd(top) ? null : top;
  }
  function restore() {
    if (!container.clientHeight) return;
    container.scrollTop = offset ?? container.scrollHeight;
    restored = container.scrollTop;
    // A shorter frame (e.g. the first replay step) can bring the end back into view.
    if (atEnd(restored)) offset = null;
  }
  container.addEventListener("scroll", remember);
  new ResizeObserver(restore).observe(container);
  // Reopening within a single frame can leave the measured size unchanged.
  // Follow visibility changes as well as actual changes to the viewport.
  const visibility = new MutationObserver(restore);
  for (const element of [container, container.closest("aside")!])
    visibility.observe(element, { attributeFilter: ["hidden"] });
  return (state: LogState, options: LogOptions) => {
    if (container.dataset.case !== state.id) offset = null;
    else remember();
    renderLog(container, state, options);
    restore();
  };
}

export function renderLog(
  container: HTMLElement,
  state: LogState,
  {
    chip,
    citation,
    openReport,
    openActivity,
    activity = false,
    view = assessment(state.events),
    t = english,
  }: LogOptions,
) {
  const { verdict, conversation, investigation } = view;
  const handlers = {
    t,
    events: state.events,
    conversation,
    chip,
    citation,
    openReport,
    openActivity,
    answer: finalNote({ ...state, events: investigation }),
    verdict,
  };
  const sameCase = container.dataset.case === state.id;
  const expanded = new Set();
  if (sameCase)
    for (const detail of container.querySelectorAll(
      "details[open]:not([data-auto])",
    ))
      expanded.add(detail.closest("article")!.dataset.event);
  const rows = journal(state.events, activity, view).map((entry) => {
    const row = logEntry(entry, handlers);
    const manual = expanded.has(entry.event.id);
    for (const detail of row.querySelectorAll("details")) {
      detail.open = activity || manual;
      detail.toggleAttribute("data-auto", activity && !manual);
    }
    return row;
  });
  if (activity) {
    for (const failure of state.failures ?? []) {
      const row = el("article");
      row.className = "journal-item entry";
      row.append(
        el("small", displayTime(failure.at)),
        el("p", failureText(failure, t)),
        el("code", failure.incidentId),
      );
      rows.push(row);
    }
  }
  container.dataset.case = state.id;
  container.replaceChildren(...rows);
}

const reports = new WeakMap<HTMLElement, ReturnType<typeof mount>>();
export function clearReport(container: HTMLElement) {
  const report = reports.get(container);
  if (report) {
    void unmount(report);
    reports.delete(container);
  }
  container.replaceChildren();
}
export function renderReport(
  container: HTMLElement,
  state: ReportState,
  {
    chip,
    t = english,
    billing,
    view: result = assessment(state.events),
  }: {
    chip: LogOptions["citation"];
    t?: Translate;
    view?: ReturnType<typeof assessment>;
    billing: ReturnType<typeof costSummary>;
  },
) {
  const { investigation, verdict } = result;
  const included = new Set(investigation);
  const later = coverageRows(
    state.events.filter((e) => !included.has(e)),
    t,
  );
  const model = reportModel(state, t, result);
  const dialog = container.closest("dialog")!;
  dialog.dataset.verdict = classification(verdict);
  dialog.querySelector("#report-title")!.textContent =
    model.conclusion || state.title;
  const historyOpen = !!container.querySelector(".report-history[open]");
  const costsOpen = !!container.querySelector(".report-costs[open]");
  clearReport(container);
  reports.set(
    container,
    mount(Report, {
      target: container,
      props: {
        state: { ...state, events: investigation },
        result,
        model,
        later,
        chip,
        t,
        billing,
        historyOpen,
        costsOpen,
      },
    }),
  );
}
