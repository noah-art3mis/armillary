import { node, disclosure } from "./dom.js";
import { english } from "./language.js";
import { assessment } from "../projections/assessment.js";
import {
  reportModel,
  coverageRows,
  classification,
  reportDetail,
  reportHeading,
} from "./report-content.js";
import { reportBody } from "./report-markdown.js";
import { annotateAnswer } from "./answer-links.js";
import { checkLabel } from "./check-target.js";
import { isObservation } from "../domain/premises.js";
import { eventTitle } from "./events.js";

function coverageTable(groups) {
  const table = node("table");
  table.className = "coverage";
  for (const group of groups) {
    const body = table.createTBody();
    for (const [name, value] of group) {
      const label = node("th", name);
      label.scope = "row";
      body.insertRow().append(label, node("td", String(value)));
    }
  }
  return table;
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
  for (const note of notes) details.append(node("small", note));
  if (rates.length) {
    const table = coverageTable([rates]);
    table.createCaption().textContent = t("Reference rates per million tokens");
    details.append(table);
  }
  return details;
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
  const report = node("div");
  report.className = "journal-report";
  const dialog = container.closest("dialog");
  const headline = dialog.querySelector("#report-title");
  const result = classification(verdict);
  dialog.dataset.verdict = result;
  const rating = node("strong", t(result));
  rating.id = "report-classification";
  const jump = chip;
  function answerBody(text) {
    const body = reportBody(text);
    annotateAnswer(body, state.events, jump);
    return body;
  }
  headline.textContent = conclusion || state.title;
  function addEvidence(parent, e) {
    const entry = node("div");
    entry.className = "report-entry";
    parent.append(entry);
    if (e !== verdict) {
      const line = node(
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
            ? node("p", text)
            : e === verdict || e.type === "finding"
              ? answerBody(text)
              : reportBody(text),
        );
    }
    for (const check of e.checks ?? []) {
      const note = node("div");
      note.className = "frame-check";
      note.append(
        node(
          "strong",
          checkLabel(check, (id) => byId.get(id), t),
        ),
        node("div", check.reason),
      );
      entry.append(note);
    }
    const groups = new Map();
    for (const evidence of citations(e)) {
      const id = evidence.id;
      if (!isObservation(evidence)) {
        const line = node("div");
        line.className = "evidence-line";
        line.append(jump(id), node("span", eventTitle(evidence)));
        entry.append(line);
        continue;
      }
      const source = byId.get(evidence.parent);
      const key = source?.id ?? id;
      if (!groups.has(key)) {
        const group = node("div"),
          head = node("div"),
          list = node("ul");
        group.className = "evidence-source";
        head.className = "evidence-line";
        if (source)
          head.append(jump(source.id), node("strong", eventTitle(source)));
        group.append(head, list);
        entry.append(group);
        groups.set(key, list);
      }
      const row = node("li");
      row.className = "evidence-line";
      row.append(jump(id), node("span", eventTitle(evidence)));
      groups.get(key).append(row);
    }
  }
  const summary = node("p");
  summary.className = "report-summary";
  summary.append(rating);
  if (conclusion) summary.append(": ", node("q", state.title));
  if (verdict) summary.append(" ", jump(verdict.id));
  report.append(summary);
  if (coverage.length) report.append(coverageTable(coverage));
  if (!verdict || state.status !== "done")
    report.append(node("small", t(reportHeading(state, verdict))));
  if (verdict) addEvidence(report, verdict);
  else
    report.append(
      node(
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
      node("h4", t("Investigator response")),
      answerBody(answer.detail),
    );
  for (const [title, entries] of sections) {
    const group = node("section");
    group.append(node("h4", t(title)));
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
