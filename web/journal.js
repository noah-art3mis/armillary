import { isObservation } from "../domain/premises.js";
import { assessHistory } from "../domain/dependencies.js";
import { displayTime } from "./time.js";
import { failureText } from "./transport.js";
import { english } from "./language.js";
import { partition } from "../domain/history.js";
import { classifications } from "../domain/classifications.js";
import { annotateAnswer } from "./answer-links.js";
import { reportBody } from "./report-markdown.js";
import { emptyTurn, sourceLink } from "../projections/graph.js";
import { openLead, housekeeping, eventTitle, label } from "./events.js";

export function journal(events, activity = false, view = partition(events)) {
  const entries = [],
    byId = new Map();
  const { conversation, verdict } = view;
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
      if (event === errors.at(-1)) entries.push({ event, errors });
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
      const row = { event, sources: [], leads: [] };
      entries.push(row);
      byId.set(event.id, row);
    }
  }
  return entries;
}
const inactive = (e) => ["stopped", "outdated"].includes(e.status);
export function assessment(events) {
  const history = partition(events);
  const { investigation, verdict, current: active, gaps } = history;
  const findings = active.filter((e) => e.type === "finding");

  const answered = new Set(
    findings
      .filter((e) => e.relation !== "insufficient" && e.relation !== "context")
      .map((e) => e.parent),
  );

  return {
    ...history,
    index: new Map(events.map((e) => [e.id, e])),
    findings,
    previous: investigation.filter((e) => e.type === "report" && e !== verdict),
    unresolved: active.filter(
      (e) =>
        (e.type === "gap" && gaps.has(e.id)) ||
        (e.type === "question" && !answered.has(e.id)),
    ),
    leads: active.filter(openLead),
  };
}

export function outcome({ status, events }, view = assessment(events)) {
  if (status === "incomplete") return "Incomplete investigation";
  if (status !== "done") return status;
  const { verdict } = view;
  return verdict ? classification(verdict) : "Provisional assessment";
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

export function logText(event, t = english) {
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

function logEntry(
  { event: e, sources, leads, errors },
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
  },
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
  const update =
    e.type === "note" &&
    e.actor === "investigator" &&
    e.title === "Investigator" &&
    e.detail;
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
    title.querySelector("svg"),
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
      t(status),
    ]
      .filter(Boolean)
      .join(" · "),
  );
  article.append(meta);
  if (errors) {
    const button = el("button", t("View errors"));
    button.className = "control compact";
    button.type = "button";
    button.onclick = () => openActivity(e.id);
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
export function installLog(container) {
  let offset = null;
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
    if (container.dataset.case !== state.id) offset = null;
    else remember();
    renderLog(container, state, options);
    restore();
  };
}

export function renderLog(
  container,
  state,
  {
    chip,
    citation,
    openReport,
    openActivity,
    activity = false,
    t = english,
    view = assessment(state.events),
  },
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
      expanded.add(detail.closest("article").dataset.event);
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

function classification(verdict) {
  return (
    verdict?.classification ??
    (classifications.includes(verdict?.title) ? verdict.title : "Unclassified")
  );
}
function reportSummary(verdict, claim) {
  const title = eventTitle(verdict);
  return title === classification(verdict) || title === claim ? "" : title;
}
export function reportDetail(verdict) {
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
function reportHeading(state, verdict) {
  if (state.status === "incomplete") return "Incomplete investigation";
  return verdict && state.status === "done"
    ? "Verdict"
    : "Provisional assessment";
}

function searchCoverage(events, t) {
  const searches = events.filter((e) => e.type === "search");
  if (!searches.length) return [];
  const results = searches.flatMap((e) => e.results ?? []);
  // The reader saves a document once, independent of page fragments.
  const documentUrl = (item) => sourceLink(item.url)?.split("#", 1)[0];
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

function coverageRows(events, t, view = assessHistory(events)) {
  const docs = events.filter((e) => e.type === "source");
  const priorCase = (e) => e.fromCase ?? e.sourceGroup;
  const cases = new Set(docs.map(priorCase).filter(Boolean));
  const { current: active, gaps } = view;
  const findings = active.filter((e) => e.type === "finding");
  const context = findings.filter((e) => e.relation === "context").length;
  const row = (items) => items.filter(([, count]) => count);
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

function coverageTable(groups) {
  const table = el("table");
  table.className = "coverage";
  for (const group of groups) {
    const body = table.createTBody();
    for (const [name, value] of group) {
      const label = el("th", name);
      label.scope = "row";
      body.insertRow().append(label, el("td", String(value)));
    }
  }
  return table;
}

function evidenceSections(findings) {
  return [
    ["Context and scope", findings.filter((e) => e.relation === "context")],
    ["Findings and evidence", findings.filter((e) => e.relation !== "context")],
  ];
}

function reportCosts({ config, charges, notes, rates, modelId }, t) {
  const details = disclosure(t("Model and costs"));
  details.className = "report-costs";
  details.querySelector("summary").addEventListener("click", () => {
    requestAnimationFrame(async () => {
      if (!details.open) return;
      await Promise.allSettled(
        details
          .getAnimations({ subtree: true })
          .map((animation) => animation.finished),
      );
      if (details.open) details.scrollIntoView({ block: "start" });
    });
  });
  const settings = [...config];
  if (modelId) settings.splice(1, 0, [t("Model ID"), modelId]);
  details.append(coverageTable([settings, charges]));
  for (const note of notes) details.append(el("small", note));
  if (rates.length) {
    const table = coverageTable([rates]);
    table.createCaption().textContent = t("Reference rates per million tokens");
    details.append(table);
  }
  return details;
}

function reportModel(state, t, view) {
  const { verdict, findings, unresolved, leads, investigation } = view;
  const { byId } = view;
  const sections = [
    [
      "Corrections",
      investigation.filter((e) => e.type === "correction" && !inactive(e)),
    ],
    ...evidenceSections(findings),
    ["Open questions", unresolved],
    ["Possible next steps", leads],
  ].filter(([, entries]) => entries.length);
  // Keep linked findings as references. Their evidence has its own section.
  function citations(event) {
    const ids = new Set(event.links);
    for (const id of ids) {
      const item = byId.get(id);
      if (item?.type === "assertion")
        for (const ref of item.links ?? [])
          if (isObservation(byId.get(ref))) ids.add(ref);
    }
    return [...ids].map((id) => byId.get(id)).filter(Boolean);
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

export function renderReport(
  container,
  state,
  { chip, t = english, billing, view = assessment(state.events) },
) {
  const { verdict, previous, investigation } = view;
  const { sections, citations, byId, conclusion, coverage, answer } =
    reportModel(state, t, view);
  const included = new Set(investigation);
  const later = coverageRows(
    state.events.filter((e) => !included.has(e)),
    t,
  );
  state = { ...state, events: investigation };
  const report = el("div");
  report.className = "journal-report";
  const dialog = container.closest("dialog");
  const headline = dialog.querySelector("#report-title");
  const result = classification(verdict);
  dialog.dataset.verdict = result;
  const rating = el("strong", t(result));
  rating.id = "report-classification";
  const jump = chip;
  function answerBody(text) {
    const body = reportBody(text);
    annotateAnswer(body, state.events, jump);
    return body;
  }
  headline.textContent = conclusion || state.title;
  function addEvidence(parent, e) {
    const entry = el("div");
    entry.className = "report-entry";
    parent.append(entry);
    if (e !== verdict) {
      const line = el(
        "h5",
        e.type === "report" ? t(classification(e)) + " · " + e.title : e.title,
      );
      line.append("\u00a0", jump(e.id));
      entry.append(line);
    }
    if (e.detail && e.detail !== e.title) {
      const text = e === verdict ? reportDetail(e) : e.detail;
      if (text)
        entry.append(
          e.actor === "user"
            ? el("p", text)
            : e === verdict || e.type === "finding"
              ? answerBody(text)
              : reportBody(text),
        );
    }
    const groups = new Map();
    for (const evidence of citations(e)) {
      const id = evidence.id;
      if (!isObservation(evidence)) {
        const line = el("div");
        line.className = "evidence-line";
        line.append(jump(id), el("span", eventTitle(evidence)));
        entry.append(line);
        continue;
      }
      const source = byId.get(evidence.parent);
      const key = source?.id ?? id;
      if (!groups.has(key)) {
        const group = el("div"),
          head = el("div"),
          list = el("ul");
        group.className = "evidence-source";
        head.className = "evidence-line";
        if (source)
          head.append(jump(source.id), el("strong", eventTitle(source)));
        group.append(head, list);
        entry.append(group);
        groups.set(key, list);
      }
      const row = el("li");
      row.className = "evidence-line";
      row.append(jump(id), el("span", eventTitle(evidence)));
      groups.get(key).append(row);
    }
  }
  const summary = el("p");
  summary.className = "report-summary";
  summary.append(rating);
  if (conclusion) summary.append(": ", el("q", state.title));
  if (verdict) summary.append(" ", jump(verdict.id));
  report.append(summary);
  if (coverage.length) report.append(coverageTable(coverage));
  if (!verdict || state.status !== "done")
    report.append(el("small", t(reportHeading(state, verdict))));
  if (verdict) addEvidence(report, verdict);
  else
    report.append(
      el(
        "p",
        previous.length
          ? t("The earlier assessment needs review.")
          : state.status === "incomplete"
            ? t("No report was accepted for this investigation.")
            : t("No verdict has been proposed yet."),
      ),
    );
  if (answer)
    report.append(
      el("h4", t("Investigator response")),
      answerBody(answer.detail),
    );
  for (const [title, entries] of sections) {
    const group = el("section");
    group.append(el("h4", t(title)));
    for (const item of entries) addEvidence(group, item);
    report.append(group);
  }
  if (later.length) {
    const followup = disclosure(t("After the report"));
    followup.append(coverageTable(later));
    report.append(followup);
  }
  if (previous.length) {
    const history = disclosure(t("Earlier assessments"));
    history.className = "report-history";
    history.open = !!container.querySelector(".report-history[open]");
    for (const old of previous) addEvidence(history, old);
    report.append(history);
  }
  const costs = reportCosts(billing, t);
  costs.open = !!container.querySelector(".report-costs[open]");
  report.append(costs);
  container.replaceChildren(report);
}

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
