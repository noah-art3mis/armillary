import type { Translate } from "./panel-search.ts";
import type { Investigation } from "./workspace.ts";
import { assessment } from "../projections/assessment.ts";
import { caseGraph } from "./case-graph.ts";
import { composer } from "./composer.ts";
import type { View, Selection, Workbench } from "./workbench.ts";
import { installControls } from "./controls.ts";
import { navigation } from "./navigation.ts";
import { createInspector } from "./inspector.ts";
import { installHome } from "./home.ts";
import { workspace } from "./workspace.svelte.ts";
import { knowledgeDialog } from "./projections.js";
import { homeSky } from "./sky.js";
import { hidePreview } from "../prototype/preview.js";
import {
  useMethodInspector,
  showMethodology,
} from "../prototype/methodology.js";
import { transport } from "./transport.ts";
import { appendReference } from "./hosted.js";
import { bindLabels, english, languageFor, translate } from "./language.js";
import { costPopover, costSummary } from "./costs.js";
import { number, label, impact } from "./events.js";
import "../prototype/chrome.js";
import { reportDialog, investigationSheet } from "./panels.ts";
import { installDrawers } from "../prototype/drawers.js";

import { reportText } from "./report-text.ts";
import { installLog, renderReport } from "./journal-view.ts";

import { installTransfers } from "./transfers.ts";
import { renderTokens } from "./tokens.js";
import { icon, nodeTypes } from "./icons.ts";
import { element as $, node } from "./elements.ts";

type MethodNode = {
  code: string;
  kind: string;
  label: string;
  detail?: string;
  href?: string;
};
let t: Translate = english;

const compact = matchMedia("(max-width: 959px)");
document.body.classList.add("case-panels");
const report = $<HTMLDialogElement>("report");

const sheet = investigationSheet((id) => {
  drawers.reveal(id);
  select(id);
});
const knowledge = knowledgeDialog((id: string) => {
  drawers.reveal(id);
  select(id);
});
const drawers = installDrawers(
  (id: string) => chip(id),
  undefined,
  [],
  sheet.draw,
);
new ResizeObserver(([entry]) => {
  $("example").style.setProperty(
    "--claim-height",
    entry.target.getBoundingClientRect().height + "px",
  );
}).observe($("case-summary"));

let imported: Investigation | undefined;
const money = (n: number) =>
  Number(n).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 6,
  });
const costs = costPopover($("spent"), $("cost-details"));
const { api, watch, disconnect } = transport((key: string) => t(key));
let current: View | undefined,
  snapshot: ReturnType<typeof assessment> | undefined,
  selected: Selection,
  budget: number | null | undefined,
  activity = false;
const byId = (id: Selection) => (id ? snapshot?.index.get(id) : undefined);
function active() {
  if (!current) throw new Error("No investigation open");
  return current;
}
function error(message: string) {
  $("error").textContent = message;
  $("error").hidden = !message;
}
async function operation(
  control: HTMLButtonElement,
  task: () => Promise<void>,
) {
  if (control.disabled) return;
  const owner = getRevision();
  error("");
  control.disabled = true;
  try {
    await task();
  } catch (e) {
    if (owner === getRevision())
      error(e instanceof Error ? e.message : String(e));
  } finally {
    control.disabled = false;
  }
}
let numbers = new Map<string, string>();
installControls();
const header = document.querySelector("#workbench header")!;
const brand = header.querySelector("h1")!;
brand.append(document.querySelector(".beta-label")!);
document
  .querySelector("#home-footer nav")!
  .prepend(header.querySelector(".byline")!);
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
  $<HTMLSelectElement>("theme").value =
    $<HTMLSelectElement>("theme").value === "Antares" ? "Polaris" : "Antares";
  $<HTMLSelectElement>("theme").dispatchEvent(new Event("change"));
  tokens();
};
$("show-tokens").onclick = () =>
  ($<HTMLAnchorElement>("tokens-back").hash = location.hash || "#start");
function render(data: View) {
  const replaying = workspace.playback?.original;
  setLanguage(replaying ?? data);
  const next = assessment(data.events);
  const { verdict } = next;
  if (
    selected &&
    current &&
    current !== data &&
    snapshot?.verdict?.id === selected
  )
    selected = verdict?.id;
  if (data !== current && !replaying && current?.status !== "replaying")
    budget = data.budget;
  current = data;
  snapshot = next;
  hidePreview();
  numbers = new Map(data.events.map((e, i) => [e.id, number(i + 1)]));
  workspace.show(data, t, snapshot);
  $("example").hidden = $("spent").hidden = false;
  $("copy-link").hidden = !!data.readOnly;
  $("download").hidden = $("save").hidden = !!replaying;
  $("replay").hidden = !workspace.actions?.replay;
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
  error(workspace.interruption ? "" : t(data.error ?? ""));
  const running = data.status === "running";
  $("open-report").hidden = false;
  $("open-report").textContent = verdict
    ? t("Open report")
    : t("Provisional report");
  $("compose").hidden = !workspace.actions?.compose;
  $("case-title").textContent = $("case-title").title = data.title;
  renderReport($("report-content"), data, {
    chip: citation,
    t,
    billing,
    view: snapshot,
  });
  appendReference($("report-content"), data, api, t, account.enabled);
  knowledge.update(data, t, numbers, snapshot);
  graph.draw();
  notes();
  detail();
  if (!running) disconnect();
  else
    watch(
      data,
      (state: Investigation) => {
        if ((state.revision ?? 0) >= (current?.revision ?? 0)) render(state);
      },
      () => {
        workspace.lost = true;
        document
          .getElementById("node-claim")
          ?.setAttribute("aria-busy", "false");
        error(t("Connection lost. Reload to check the saved investigation."));
      },
    );
}
const renderConversation = installLog($("conversation"));
function notes() {
  const current = active();
  renderConversation(current, {
    view: view.snapshot,
    t,
    chip: eventButton,
    activity,
    openActivity(id) {
      $("activity").click();
      const row = $("conversation").querySelector<HTMLElement>(
        '[data-event="' + CSS.escape(id) + '"]',
      )!;
      row.tabIndex = -1;
      row.focus({ preventScroll: true });
      row.scrollIntoView({ block: "center" });
    },
    openReport: () => $("open-report").click(),
    citation,
  });
  if (workspace.playback) {
    const row = $("conversation").lastElementChild;
    row?.setAttribute("aria-current", "step");
    if (row instanceof HTMLElement)
      document
        .getElementById("node-" + row.dataset.event)
        ?.setAttribute("aria-current", "step");
  }
  drawers.select(selected);
}
function detail() {
  const current = active();
  syncTarget();
  const e = byId(selected);
  const affected = new Set(impact(current.events, selected));
  for (const id of Object.keys(graph.cards))
    document
      .getElementById("node-" + id)
      ?.toggleAttribute("data-affected", affected.has(id));
  $("detail").hidden = !e;
  if (e) inspect(e);
}
$("activity").onclick = () => {
  activity = !activity;
  $("activity").setAttribute("aria-pressed", String(activity));
  notes();
};
const allowMotion = matchMedia("(prefers-reduced-motion: no-preference)");
const navigateSky = homeSky(document.querySelector("canvas.sky"), allowMotion);
$<HTMLButtonElement>("run").onclick = () =>
  send(
    $<HTMLButtonElement>("run"),
    active().status === "running"
      ? { action: "pause" }
      : { action: "resume", budget: budget ?? null },
  );
$("change-budget").onclick = () => {
  const sheet = $<HTMLDialogElement>("budget-sheet");
  const owner = getRevision();
  $<HTMLInputElement>("amount").value = String(budget ?? "");
  sheet.returnValue = "";
  sheet.onclose = () => {
    if (sheet.returnValue !== "apply" || owner !== getRevision()) return;
    budget = $<HTMLInputElement>("amount").value
      ? $<HTMLInputElement>("amount").valueAsNumber
      : null;
    render(active());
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
document.querySelector<HTMLAnchorElement>(".method-link")!.onclick = () => {
  document.querySelector<HTMLAnchorElement>("#methodology > a")!.hash =
    location.hash || "#start";
};
installTransfers({
  api,
  error,
  t: (key) => t(key),
  get current() {
    return active();
  },
  get hosted() {
    return account.enabled;
  },
  open(value) {
    imported = value;
    history.pushState(null, "", "#archive");
    navigate();
  },
});
workspace.onFrame = (frame) => {
  if (frame.status === "replaying") selected = undefined;
  render(frame);
};
$("replay").onclick = () => {
  $("menu").hidePopover();
  workspace.toggle();
};
$("view-knowledge").onclick = () => {
  workspace.pause();
  hidePreview();
  knowledge.show(active(), t, numbers, view.snapshot);
};
const { navigate, revision: getRevision } = navigation({
  api,
  disconnect,
  navigateSky,
  showMethodology,
  selection: () => selected,
  current: () => current,
  hosted: () => account.enabled,
  archive: () => imported,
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
  showCase(data, returnId) {
    header.prepend(brand);
    render(data);
    if (!compact.matches) $("notes-toggle").click();
    if (returnId && byId(returnId)) select(returnId);
  },
  error,
});
const { account, home, caseTitle } = installHome({
  api,
  operation,
  error,
  navigate,
  t: (key) => t(key),
  get revision() {
    return getRevision();
  },
  get current() {
    return current;
  },
});
const translateKey: Translate = (key) => t(key);
const view: Workbench = {
  get snapshot() {
    if (!snapshot) throw new Error("No investigation open");
    return snapshot;
  },
  current: active,
  selection: () => selected,
  byId,
  numberFor: (id) => numbers.get(id)!,
};
const graph = caseGraph({
  view,
  t: translateKey,
  sheet,
  drawers,
  detail,
  changeSelection(id) {
    selected = id;
  },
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
  copyText: () => reportText(active(), t, view.snapshot),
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
} = createInspector({
  view,
  graph,
  t: translateKey,
  caseTitle,
  money,
  dialog,
  drawers,
  prepareCorrection,
  send,
});
const language = $<HTMLSelectElement>("language"),
  applyLabels = bindLabels(document.body);
const preferenceKey = "armillary.language";
try {
  language.value = localStorage.getItem(preferenceKey) || "auto";
} catch {}
if (!language.value) language.value = "auto";
let locale: string | undefined;
function setLanguage(data: View | null) {
  const next = languageFor(data, language.value, navigator.language);
  if (next === locale) return;
  document.documentElement.lang = locale = next;
  t = translate(locale);
  applyLabels(t);
}
language.onchange = () => {
  try {
    localStorage.setItem(preferenceKey, language.value);
  } catch {}
  $("menu").hidePopover();
  if (current) render(current);
  else {
    setLanguage(null);
    home().catch((e) => error(e instanceof Error ? e.message : String(e)));
  }
};
useMethodInspector(
  (body: HTMLElement, item: MethodNode) =>
    renderInspector(
      body,
      {
        type: item.kind.toLowerCase(),
        title: item.label,
        detail: item.detail,
        url: item.href,
      },
      item.code,
    ).title,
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
    error(t(e instanceof Error ? e.message : String(e)));
  }
}
boot();
