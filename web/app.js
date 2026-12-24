import { navigation } from "./navigation.js";
import { caseGraph } from "./case-graph.js";
import { inspector } from "./inspector.js";
import { composer } from "./composer.js";
import { label, number, impact } from "./events.js";
import { intake } from "./intake.js";
import { homeScreen } from "./home.js";
import { benchmarks } from "./benchmarks.js";
import { caseFiles } from "./files.js";
import { createReplay } from "./replay.js";
import { knowledgeDialog } from "./projections.js";
import { homeSky } from "./sky.js";
import { hidePreview } from "../prototype/preview.js";
import { useMethodInspector } from "../prototype/methodology.js";
import { transport, failureText } from "./transport.js";
import { assessment } from "../projections/assessment.js";

import { hostedControls, appendReference } from "./hosted.js";
import { bindLabels, english, languageFor, translate } from "./language.js";
import { costPopover, costSummary } from "./costs.js";
import "../prototype/chrome.js";
import { reportDialog, investigationSheet } from "./panels.jsx";
import { installDrawers } from "../prototype/drawers.js";

import { outcome, installLog, renderReport, reportText } from "./journal.js";
import { renderTokens } from "./tokens.js";
import { icon, nodeTypes } from "./icons.js";
import { $, node } from "./dom.js";
let t = english;
const compact = matchMedia("(max-width: 959px)");
document.body.classList.add("case-panels");
const report = $("report");

const sheet = investigationSheet((id) => {
  drawers.reveal(id);
  select(id);
});
const knowledge = knowledgeDialog((id) => {
  drawers.reveal(id);
  select(id);
});
const drawers = installDrawers((id) => chip(id), {}, [], sheet.draw);
new ResizeObserver(([entry]) => {
  $("example").style.setProperty(
    "--claim-height",
    entry.target.getBoundingClientRect().height + "px",
  );
}).observe($("case-summary"));

const money = (n) =>
  Number(n).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 6,
  });
const costs = costPopover($("spent"), $("cost-details"));
const { api, watch, disconnect } = transport((key) => t(key));
const caseHash = (id) => "#case=" + encodeURIComponent(id);
let current,
  snapshot,
  selected,
  budget,
  activity = false;
const byId = (id) => snapshot?.index.get(id);
function error(message) {
  $("error").textContent = message;
  $("error").hidden = !message;
}
async function operation(control, task) {
  if (control.disabled) return;
  const owner = getRevision();
  error("");
  control.disabled = true;
  try {
    await task();
  } catch (e) {
    if (owner === getRevision()) error(e.message);
  } finally {
    control.disabled = false;
  }
}
for (const [id, type] of [
  ["begin", "instruction"],
  ["replay", "play"],
  ["open-investigation", "search"],
  ["open-evidence", "evidence"],
  ["view-knowledge", "knowledge"],
  ["context-toggle", "time"],
  ["pick-time", "calendar"],
  ["attach", "attach"],
  ["provider", "provider"],
  ["search-provider", "search"],
  ["language-field", "language"],
  ["show-tokens", "tokens"],
  ["hosted-sample", "shuffle"],
  ["browse-averitec", "advanced"],
  ["benchmark-shuffle", "shuffle"],
  ["settings-toggle", "settings"],
  ["funding-button", "settings"],
  ["save", "save"],
  ["export-all", "download"],
  ["import-case", "open"],
  ["use-keys", "settings"],
  ["advanced-label", "advanced"],
  ["download", "download"],
  ["copy-link", "connect"],
  ["copy-report", "copy"],
])
  $(id).insertAdjacentHTML("afterbegin", icon(type));
let numbers = new Map();
for (const field of document.querySelectorAll(
  "#home button:not(.text-action),#home input:not([type=file]),#home select,#budget-sheet input,#budget-sheet button,#report .report-actions button",
))
  field.classList.add("control");
for (const control of document.querySelectorAll(
  "#method-toggle,.toolbar button,#compose button,#activity,#connections,#expand",
))
  control.classList.add("control", "compact");
const header = document.querySelector("#workbench header");
const brand = header.querySelector("h1");
brand.append(document.querySelector(".beta-label"));
document
  .querySelector("#home-footer nav")
  .prepend(header.querySelector(".byline"));
function tokens() {
  renderTokens($("tokens"), renderInspector);
  const list = node("section", "");
  list.className = "type-icons";
  list.append(node("h3", "Node icons"));
  for (const type of [...nodeTypes, "supports", "contradicts"]) {
    const item = node("span", "");
    const finding = type === "supports" || type === "contradicts";
    item.innerHTML = finding ? icon("finding", type) : icon(type);
    item.append(finding ? "Finding · " + type : label({ type }));
    list.append(item);
  }
  $("tokens").append(list);
}
$("token-theme").onclick = () => {
  $("theme").value = $("theme").value === "Antares" ? "Polaris" : "Antares";
  $("theme").onchange();
  tokens();
};
$("show-tokens").onclick = () =>
  ($("tokens-back").hash = location.hash || "#start");
for (const [field, submit] of [
  ["claim", "begin"],
  ["message", "send"],
]) {
  $(field).addEventListener("keydown", (event) => {
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.isComposing ||
      event.defaultPrevented
    )
      return;
    event.preventDefault();
    if (!event.repeat && !$(submit).disabled) $(submit).click();
  });
}

function render(data) {
  const replaying = replay.source;
  setLanguage(replaying ?? data);
  const next = assessment(data.events);
  const { verdict } = next;
  if (
    selected &&
    current &&
    current !== data &&
    snapshot.verdict?.id === selected
  )
    selected = verdict?.id;
  const resumable = ["paused", "failed", "incomplete"].includes(data.status);
  if (data !== current && !replaying && current?.status !== "replaying")
    budget = data.budget;
  current = data;
  snapshot = next;
  hidePreview();
  numbers = new Map(data.events.map((e, i) => [e.id, number(i + 1)]));
  $("example").hidden = $("case-status").hidden = $("spent").hidden = false;
  $("copy-link").hidden = !!data.readOnly;
  $("download").hidden = $("save").hidden = !!replaying;
  $("play").hidden = !replaying;
  $("replay").hidden = !!replaying || data.status === "running";
  $("end").hidden = !replaying;
  $("case-status").toggleAttribute("data-replaying", !!replaying);
  $("speed-field").hidden = $("position").hidden = !replaying;
  const state = replaying
    ? t("Replay") + " " + (replay.step + 1) + " / " + replay.length
    : outcome(data, snapshot);
  const interruption =
    data.status === "failed" &&
    (data.failure ? failureText(data.failure, t) : data.error);
  const statusHost =
    data.status === "done"
      ? $("case-summary")
      : document.querySelector("#case-status .case-heading");
  if ($("status").parentElement !== statusHost) statusHost.prepend($("status"));
  $("status").replaceChildren(
    node(data.status === "done" ? "strong" : "span", t(interruption || state)),
    ...(data.readOnly && !replaying
      ? [node("small", t("Read-only archive"))]
      : []),
  );
  const billing = costSummary(
    replaying ?? data,
    budget,
    money,
    t,
    document.documentElement.lang,
  );
  costs.render(billing);
  $("spent").textContent =
    money(data.cost ?? 0) +
    (budget != null ? " / " + money(budget) : "") +
    (data.uncertain ? " · " + t("charge unconfirmed") : "");
  error(interruption ? "" : t(data.error));
  const running = data.status === "running";
  $("status").toggleAttribute("data-running", running);
  $("status").toggleAttribute("data-paused", data.status === "paused");
  $("run").hidden = data.readOnly || (!running && !resumable);
  $("run").textContent = running ? t("Pause") : t("Resume");
  $("change-budget").hidden =
    data.readOnly || !resumable || data.provider === "airport";
  $("open-report").hidden = false;
  $("open-report").textContent = verdict
    ? t("Open report")
    : t("Provisional report");
  $("compose").hidden =
    !!data.readOnly || (resumable && data.status !== "incomplete");
  $("case-title").textContent = $("case-title").title = data.title;
  $("status").dataset.verdict = data.status === "done" ? state : "";
  renderReport($("report-content"), data, {
    chip: citation,
    t,
    billing,
    view: snapshot,
  });
  appendReference($("report-content"), data, api, t);
  knowledge.update(data, t, numbers, snapshot);
  graph.draw();
  notes();
  detail();
  if (!running) disconnect();
  else
    watch(
      data,
      (state) => {
        if (state.revision >= current.revision) render(state);
      },
      () => {
        $("status").removeAttribute("data-running");
        $("node-claim")?.setAttribute("aria-busy", "false");
        error(t("Connection lost. Reload to check the saved investigation."));
      },
    );
}
const renderConversation = installLog($("conversation"));
function notes() {
  renderConversation(current, {
    view: snapshot,
    t,
    chip: eventButton,
    activity,
    openActivity(id) {
      $("activity").click();
      const row = $("conversation").querySelector(
        '[data-event="' + CSS.escape(id) + '"]',
      );
      row.tabIndex = -1;
      row.focus({ preventScroll: true });
      row.scrollIntoView({ block: "center" });
    },
    openReport: () => $("open-report").click(),
    citation,
  });
  if (replay.source) {
    const row = $("conversation").lastElementChild;
    row?.setAttribute("aria-current", "step");
    if (row)
      $("node-" + row.dataset.event)?.setAttribute("aria-current", "step");
  }
  drawers.select(selected);
}
function detail() {
  syncTarget();
  const e = byId(selected);
  const affected = new Set(impact(current.events, selected));
  for (const id of Object.keys(graph.cards))
    $("node-" + id)?.toggleAttribute("data-affected", affected.has(id));
  $("detail").hidden = !e;
  if (e) inspect(e);
}
$("activity").onclick = () => {
  activity = !activity;
  $("activity").setAttribute("aria-pressed", activity);
  notes();
};
const allowMotion = matchMedia("(prefers-reduced-motion: no-preference)");
const navigateSky = homeSky(document.querySelector("canvas.sky"), allowMotion);
$("run").onclick = () =>
  send(
    $("run"),
    current.status === "running"
      ? { action: "pause" }
      : { action: "resume", budget: budget ?? null },
  );
$("change-budget").onclick = () => {
  const sheet = $("budget-sheet");
  const owner = getRevision();
  $("amount").value = budget ?? "";
  sheet.returnValue = "";
  sheet.onclose = () => {
    if (sheet.returnValue !== "apply" || owner !== getRevision()) return;
    budget = $("amount").value ? $("amount").valueAsNumber : null;
    render(current);
  };
  sheet.showModal();
};

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if ($("citation-preview").matches(":popover-open")) {
    event.preventDefault();
    hidePreview();
    return;
  }
  if (document.querySelector(":modal,:popover-open")) return;
  if (!drawers.escape($("detail").hidden) && selected) $("dismiss").click();
});
document.querySelector(".method-link").onclick = () => {
  document.querySelector("#methodology > a").hash = location.hash || "#start";
};
const replay = createReplay({
  speed: () => Number($("speed").value),
  changed: playbackLabel,
  show(frame) {
    selected = undefined;
    $("position").max = replay.length - 1;
    $("position").value = replay.step;
    render(frame);
  },
});
$("end").innerHTML = icon("end");
function playbackLabel() {
  const play = $("play");
  play.title = replay.playing
    ? t("Pause")
    : replay.source
      ? t("Play")
      : t("Replay");
  play.setAttribute("aria-label", play.title);
  if (replay.source) play.innerHTML = icon(replay.playing ? "pause" : "play");
  else play.textContent = play.title;
}
$("speed").onchange = replay.reschedule;
$("position").oninput = () => replay.seek(Number($("position").value));
$("replay").onclick = $("play").onclick = () => {
  $("menu").hidePopover();
  replay.toggle(current);
};
$("end").onclick = () => render(replay.exit());
$("view-knowledge").onclick = () => {
  replay.pause();
  hidePreview();
  knowledge.show(current, t, numbers, snapshot);
};

const translateKey = (key) => t(key);
const getCase = () => current;
const { navigate, revision: getRevision } = navigation({
  api,
  disconnect,
  replay,
  navigateSky,
  selection: () => selected,
  current: getCase,
  hosted: () => account.enabled,
  archive: () => files.imported,
  dismiss() {
    pinned.clear();
    costs.hide();
  },
  reset() {
    drawers.hideAll();
    graph.reset();
    selected = current = budget = snapshot = undefined;
    draft.reset();
  },
  tokens,
  home() {
    setLanguage(null);
    $("home-brand").prepend(brand);
    return home();
  },
  showCase(snapshot, returnId) {
    header.prepend(brand);
    render(snapshot);
    if (!compact.matches) $("notes-toggle").click();
    if (returnId && byId(returnId)) select(returnId);
  },
  error,
});
const account = hostedControls(api, translateKey, home);
const submission = intake({
  api,
  account,
  t: translateKey,
  revision: getRevision,
  error,
  navigate,
  home,
  caseHash,
});
const library = homeScreen({
  api,
  t: translateKey,
  operation,
  revision: getRevision,
  account,
  caseHash,
  current: getCase,
  intake: submission,
  error,
});
function home() {
  return library.home();
}
benchmarks({
  api,
  t: translateKey,
  operation,
  revision: getRevision,
  intake: submission,
});
const files = caseFiles({
  api,
  account,
  t: translateKey,
  error,
  current: getCase,
  navigate,
});
const view = {
  get snapshot() {
    return snapshot;
  },
  current: getCase,
  selection: () => selected,
  byId,
  numberFor: (id) => numbers.get(id),
};
const graph = caseGraph({
  view,
  changeSelection: (id) => {
    selected = id;
  },
  t: translateKey,
  replay,
  sheet,
  drawers,
  detail,
  refreshPins: () => pinned.refresh(),
  bindPreview: (button, id) => bindPreview(button, id),
});
const { select } = graph;
const draft = composer({
  view,
  select,
  t: translateKey,
  compact,
  sheet,
  allowMotion,
  detail,
  api,
  revision: getRevision,
  error,
  operation,
  render,
});
const { send, syncTarget, prepareCorrection } = draft;
const dialog = reportDialog(report, {
  select,
  clearPins: (host) => pinned.clear(host),
  copyText: () => reportText(current, t, snapshot),
  t: translateKey,
});
const {
  pinned,
  inspect,
  renderInspector,
  bindPreview,
  chip,
  eventButton,
  citation,
} = inspector({
  view,
  graph,
  t: translateKey,
  caseHash,
  library,
  money,
  replay,
  dialog,
  drawers,
  prepareCorrection,
  send,
});
const language = $("language"),
  applyLabels = bindLabels(document.body);
const preferenceKey = "armillary.language";
try {
  language.value = localStorage.getItem(preferenceKey) || "auto";
} catch {}
if (!language.value) language.value = "auto";
let locale;
function setLanguage(data) {
  const next = languageFor(data, language.value, navigator.language);
  if (next === locale) return;
  document.documentElement.lang = locale = next;
  t = translate(locale);
  applyLabels(t);
  playbackLabel();
}
language.onchange = () => {
  try {
    localStorage.setItem(preferenceKey, language.value);
  } catch {}
  $("menu").hidePopover();
  if (current) render(current);
  else {
    setLanguage(null);
    home().catch((e) => error(e.message));
  }
};
useMethodInspector((body, item) =>
  renderInspector(
    body,
    {
      type: item.kind.toLowerCase(),
      title: item.label,
      detail: item.detail,
      url: item.href,
    },
    item.code,
  ),
);

setLanguage(null);
async function boot() {
  try {
    await account.boot();
    if (location.hash.startsWith("#case=") || location.hash === "#tokens")
      account.update((await api("/api/config")).hosted);
    await navigate();
  } catch (e) {
    await navigate();
    error(t(e.message));
  }
}
boot();
