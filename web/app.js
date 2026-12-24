import { displayTime } from "./time.js";
import { intake } from "./intake.js";
import { homeScreen } from "./home.js";
import { benchmarks } from "./benchmarks.js";
import { caseFiles } from "./files.js";
import { createReplay } from "./replay.js";
import { pinnedCards } from "./pinned.js";
import { evidenceCards, knowledgeDialog, qualifiers } from "./projections.js";
import { homeSky } from "./sky.js";
import { bindPopover, hidePreview } from "../prototype/preview.js";
import {
  showMethodology,
  useMethodInspector,
} from "../prototype/methodology.js";
import { transport, failureText, caseUrl } from "./transport.js";
import { partition } from "../domain/history.js";
import { hostedControls, appendReference } from "./hosted.js";
import { bindLabels, english, languageFor, translate } from "./language.js";
import { annotateAnswer } from "./answer-links.js";
import { highlightedPassage } from "./excerpt.js";
import { costPopover, costSummary } from "./costs.js";
import { markdownBody, reportBody } from "./report-markdown.js";
import { pulse } from "./pulse.js";
import { graph } from "../prototype/graph.js";
import { extractedLink, sourceLink, thread } from "../projections/graph.js";
import {
  mapEvents,
  eventTitle,
  number,
  references,
  label,
  connections,
  impact,
} from "./events.js";
import "../prototype/chrome.js";
import { reportDialog, investigationSheet } from "./panels.jsx";
import { installDrawers } from "../prototype/drawers.js";

import {
  outcome,
  reportDetail,
  installLog,
  renderReport,
  reportText,
} from "./journal.js";
import { renderMedia } from "./media.js";
import { renderTokens } from "./tokens.js";
import { icon, nodeTypes } from "./icons.js";
import { $, button, node, externalLink } from "./dom.js";
let t = english;
const message = $("message");
const compact = matchMedia("(max-width: 959px)");
// Native dialogs and the menu above the sheet own Escape, including the source reader.
window.addEventListener(
  "keydown",
  (event) => {
    if (
      event.key === "Escape" &&
      document.querySelector("dialog:modal:not(#report),#menu:popover-open")
    )
      event.stopPropagation();
  },
  true,
);
document.body.classList.add("case-panels");
const report = $("report");
reportDialog(report);
const sheet = investigationSheet((id) => {
  drawers.reveal(id);
  select(id);
});
const knowledge = knowledgeDialog((id) => {
  drawers.reveal(id);
  select(id);
});
const drawers = installDrawers(chip, {}, [], sheet.draw);
new ResizeObserver(([entry]) => {
  $("example").style.setProperty(
    "--claim-height",
    entry.target.getBoundingClientRect().height + "px",
  );
}).observe($("case-summary"));

let cards = {};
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
  canvas,
  selected,
  target,
  budget,
  activity = false,
  revision = 0;
const expanded = new Set();
let allBranches = false;
const byId = (id) => current?.events.find((e) => e.id === id);
const camera = {
  held: false,
  hold() {
    camera.held = true;
  },
};
function error(message) {
  $("error").textContent = message;
  $("error").hidden = !message;
}
async function operation(control, task) {
  if (control.disabled) return;
  const owner = revision;
  error("");
  control.disabled = true;
  try {
    await task();
  } catch (e) {
    if (owner === revision) error(e.message);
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

let methodPin;
async function navigate(data) {
  const fromCase = !!current && !$("example").hidden && !$("workbench").hidden;
  const returning = methodPin;
  methodPin =
    location.hash === "#methodology" && selected
      ? { hash: document.querySelector("#methodology > a").hash, id: selected }
      : undefined;
  const n = ++revision;
  disconnect();
  const toTokens = !account.enabled && location.hash === "#tokens";
  if (toTokens) replay.pause();
  else replay.exit();
  const toCase =
    location.hash.startsWith("#case=") ||
    (location.hash === "#archive" && files.imported);
  const toHome =
    !toCase && !["#tokens", "#methodology"].includes(location.hash);
  const flight = navigateSky?.(
    toCase && $("home").getClientRects().length > 0,
    fromCase && toHome,
  );
  let revealHome;
  if (fromCase && toHome && flight) {
    $("workbench").inert = true;
    $("menu").hidePopover();
    revealHome = await flight;
    if (n !== revision) return;
  }
  $("benchmark-reference").close();
  pinned.clear();
  $("knowledge-view").close();
  $("benchmark").close();
  $("saved").close();
  $("settings").close();
  $("privacy").close();
  $("models").close();
  $("search-providers").close();
  $("budget-sheet").close("cancel");
  hidePreview();
  costs.hide();
  $("token-page").hidden = !toTokens;
  if (toTokens) {
    $("menu").hidePopover();
    $("workbench").hidden = false;
    showMethodology(false);
    tokens();
    $("workbench").inert = true;
    window.scrollTo(0, 0);
    return;
  }
  $("tokens").replaceChildren();
  $("workbench").inert = false;
  hidePreview();
  drawers.hideAll();
  report.close();
  $("report-content").replaceChildren();
  $("relations").close();
  $("menu").hidePopover();
  $("detail").hidden = true;
  for (const id of [
    "save",
    "download",
    "copy-link",
    "case-status",
    "spent",
    "replay",
  ])
    $(id).hidden = true;
  $("workbench").hidden = location.hash === "#methodology";
  showMethodology($("workbench").hidden);
  canvas?.destroy();
  canvas = null;
  camera.held = false;
  camera.positions?.clear();
  camera.projection = undefined;
  selected = target = current = budget = undefined;
  expanded.clear();
  allBranches = false;
  message.value = "";
  sizeMessage();

  $("example").hidden = $("home").hidden = true;
  error("");
  try {
    if ($("workbench").hidden) return;
    if (!toCase) {
      setLanguage(null);
      $("home-brand").prepend(brand);
      try {
        await home();
      } finally {
        revealHome?.();
      }
      return;
    }
    header.prepend(brand);
    const snapshot =
      location.hash === "#archive"
        ? files.imported
        : (data ??
          (await api(caseUrl(decodeURIComponent(location.hash.slice(6))))));
    if (n === revision) {
      render(snapshot);
      if (!compact.matches) $("notes-toggle").click();
      if (returning?.hash === location.hash && byId(returning.id))
        select(returning.id);
    }
  } catch (e) {
    if (n === revision) error(e.message);
  }
}
window.onhashchange = () =>
  location.hash.startsWith("#sign-in=") ? location.reload() : navigate();
window.addEventListener("pagehide", disconnect);
window.addEventListener("pageshow", (e) => {
  if (e.persisted) navigate();
});
function render(data) {
  const replaying = replay.source;
  setLanguage(replaying ?? data);
  const { verdict } = partition(data.events);
  if (
    selected &&
    current &&
    current !== data &&
    partition(current.events).verdict?.id === selected
  )
    selected = verdict?.id;
  const resumable = ["paused", "failed", "incomplete"].includes(data.status);
  if (data !== current && !replaying && current?.status !== "replaying")
    budget = data.budget;
  current = data;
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
    : outcome(data);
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
  renderReport($("report-content"), data, { chip: citation, t, billing });
  appendReference($("report-content"), data, api, t);
  knowledge.update(data, t, numbers);
  draw();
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
function draw() {
  if (canvas?.captured) {
    canvas.captured.addEventListener("lostpointercapture", refreshAfterDrag, {
      once: true,
    });
    return;
  }
  hidePreview();
  const focus = document.activeElement.closest(".point")?.id;
  const prior = canvas?.snapshot();
  canvas?.destroy();
  if (allBranches)
    for (const e of current.events)
      if (e.type === "claim" || e.type === "question") expanded.add(e.id);
  const map = $("workbench").querySelector(".map");
  $("open-investigation").setAttribute(
    "aria-pressed",
    String(!camera.projection),
  );
  $("open-evidence").setAttribute("aria-pressed", String(!!camera.projection));
  cards = camera.projection
    ? evidenceCards(current.events, t)
    : mapEvents(current.events, expanded, selected, t);

  $("expand").hidden = Boolean(camera.projection);
  $("branches-toggle").hidden = Boolean(camera.projection);
  const toggle = $("branches-toggle");
  toggle.title = expanded.size
    ? t("Collapse all branches")
    : t("Expand all branches");
  toggle.setAttribute("aria-label", toggle.title);
  toggle.querySelector("span").textContent = expanded.size
    ? t("Collapse all")
    : t("Expand all");
  toggle
    .querySelector("path")
    .setAttribute(
      "d",
      expanded.size ? "M6 4l6 6 6-6M6 20l6-6 6 6" : "M6 9l6-6 6 6M6 15l6 6 6-6",
    );
  canvas = graph(
    map,
    (id, event) => {
      if (!event.detail || event.pointerType === "touch" || replay.playing)
        select(id);
    },
    () => select(null),
    cards,
    prior,
    camera,
    (links, motion, signal) =>
      pulse(links, cards, $("animate-connections"), motion, signal),
  );
  $("node-claim")?.setAttribute(
    "aria-busy",
    String(current.status === "running" && !current.readOnly),
  );
  pinned.refresh();
  for (const id of Object.keys(cards)) bindPreview($("node-" + id), id);
  const latest = current.events.at(-1);
  if (
    (current.status === "running" || replay.source) &&
    ["investigator", "reader", "reviewer"].includes(latest?.actor)
  )
    $("node-" + latest.id)?.setAttribute("data-agent", "");
  canvas.select(selected);
  if (focus) $(focus)?.focus({ preventScroll: true });
  sheet.update(current, t, cards, selected);
}
function refreshAfterDrag(event) {
  // Let the browser dispatch the click before replacing its target.
  requestAnimationFrame(() => {
    if (event.target.isConnected) draw();
  });
}
function select(id) {
  if (id) replay.pause();
  hidePreview();
  const leavingLink = selected !== id && extractedLink(byId(selected));
  selected = id;
  const reveal = id && !cards[id];
  if (reveal && camera.projection) camera.projection = undefined;
  if (reveal) expanded.add(thread(current.events, id));
  if (reveal || leavingLink) draw();
  else sheet.update(current, t, cards, selected);
  canvas?.select(id);
  drawers.select(id);
  detail();
  if (id) $("inspector").focus({ preventScroll: true });
}
function chip(id) {
  return eventButton(id);
}
function eventButton(id, text) {
  const event = byId(id);
  if (event) text ??= eventTitle(event, t);
  const b = button(text || t("Unavailable"), () => {
    if (!byId(id)) return;
    $("relations").close();
    if (report.open) {
      if (report.contains(b)) returnChip = b;
      const panel = $("detail");
      if (!report.contains(panel)) {
        panel.popover = "manual";
        report.append(panel);
      }
      panel.hidden = false;
      if (!panel.matches(":popover-open")) panel.showPopover();
    } else drawers.reveal(id);
    select(id);
  });
  b.className = "chip";
  b.dataset.node = id;
  b.dataset.number = numbers.get(id);
  if (event)
    b.insertAdjacentHTML("afterbegin", icon(event.type, event.relation));
  return b;
}
const pinned = pinnedCards({
  button,
  t: (key) => t(key),
  byId,
  render(body, item) {
    if (inspectContents(body, item))
      body.append(button(t("Connections"), () => showConnections(item.id)));
  },
});
function pinAction(id, anchor) {
  const pin = button(t("Pin"), () => {
    replay.pause();
    pinned.add(id, anchor);
    if (anchor === panel) {
      if (report.contains(panel)) closeReference();
      else select(null);
    }
    hidePreview();
  });
  pin.dataset.pin = "";
  pin.insertAdjacentHTML("afterbegin", icon("pin"));
  return pin;
}
function citation(id, result) {
  const b = chip(id),
    item = byId(id);
  b.classList.add("citation");
  const label = result
    ? t("Search result") + " · " + result.title
    : eventTitle(item, t);
  b.setAttribute("aria-label", "#" + numbers.get(id) + " " + label);
  if (result)
    b.addEventListener("click", () => {
      const target = Array.from(
        $("inspector").querySelectorAll(":scope > a"),
      ).find((a) => a.href === result.url);
      target?.focus();
      target?.scrollIntoView({ block: "nearest" });
    });
  b.replaceChildren();
  b.innerHTML = icon(item.type, item.relation);
  b.append(numbers.get(id));
  bindPreview(b, id, result);
  return b;
}
function bindPreview(b, id, result) {
  bindPopover(
    b,
    (body) => {
      if (b.classList.contains("point") && (canvas.captured || replay.playing))
        return;
      const item = byId(id);
      if (!item || report.contains(panel)) return;
      renderInspector(body, item, numbers.get(id), byId(item.parent));
      body.prepend(pinAction(id, $("citation-preview")));
      return report.open ? report : $("workbench");
    },
    result,
  );
}
function description(e, code) {
  return [
    "#" + code,
    t(label(e)),
    e.status === "complete" ? null : t(e.status),
    t(e.relation),
    e.cost != null && money(e.cost),
  ]
    .filter(Boolean)
    .join(" · ");
}
const renderConversation = installLog($("conversation"));
function notes() {
  renderConversation(current, {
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
function prepareCorrection(id, text) {
  if (
    $("compose").hidden ||
    (message.value && !confirm(t("Replace your current draft?")))
  )
    return;
  message.value = "#" + numbers.get(id) + " " + text;
  target = id;
  if (compact.matches) select(null);
  if ($("notes").hidden) $("notes-toggle").click();
  syncTarget();
  sheet.showLog();
  sizeMessage();
  message.focus();
}
function syncTarget() {
  let ids;
  try {
    ids = references(current.events, message.value);
  } catch {
    ids = [];
  }
  const pinned = byId(ids[0] ?? (target === undefined ? selected : target));
  $("target-row").hidden = !pinned;
  $("clear").hidden = ids.length > 0;
  $("target").textContent = pinned
    ? ids.length > 1
      ? ids.map((id) => "#" + numbers.get(id)).join(" · ")
      : "#" + numbers.get(pinned.id) + " · " + eventTitle(pinned, t)
    : "";
}
function detail() {
  syncTarget();
  const e = byId(selected);
  const affected = new Set(impact(current.events, selected));
  for (const id of Object.keys(cards))
    $("node-" + id)?.toggleAttribute("data-affected", affected.has(id));
  $("detail").hidden = !e;
  if (e) inspect(e);
}
function renderInspector(body, e, code, parent, onCorrect) {
  const title = node("h3", eventTitle(e, t));

  const stance = e.stance !== e.title && e.stance !== e.detail && e.stance;
  const result = e.type === "report" && e.classification;
  const header = node("small", description(e, code));
  if (
    result &&
    ![title.textContent, stance].some(
      (text) =>
        text &&
        (text.toLowerCase() === result.toLowerCase() ||
          text.toLowerCase().startsWith(result.toLowerCase() + ":")),
    )
  ) {
    header.append(" · ", t(result));
  }
  body.replaceChildren(header, title);
  if (stance) {
    const assessment = node("p", stance);
    assessment.className = "card-assessment";
    body.append(assessment);
  }

  for (const [title, url] of [
    ["Original ↗", sourceLink(e.url)],
    [t("Archived ↗"), sourceLink(e.original, true)],
  ]) {
    if (!url) continue;
    body.append(externalLink(title, url));
  }
  const media = renderMedia(body, e, onCorrect, t);
  body.append(qualifiers(e, t, byId));
  if (e.uncertainty)
    body.append(node("small", t("Uncertainty") + " · " + e.uncertainty));
  if (e.time || e.place)
    body.append(
      node("small", [displayTime(e.time), e.place].filter(Boolean).join(" · ")),
    );
  if (e.query) body.append(node("code", e.query));
  if (e.excludedByDate)
    body.append(
      node("small", t("Excluded by date") + " · " + e.excludedByDate),
    );
  if (e.dateWarning || e.publishedDate)
    body.append(
      node("small", t(e.dateWarning) || displayTime(e.publishedDate)),
    );
  if (!media && e.quote) {
    body.append(
      highlightedPassage(parent?.detail ?? "", e.quote) ??
        node("blockquote", e.quote),
    );
  }
  for (const result of e.results ?? []) {
    const url = sourceLink(result.url);
    if (url) body.append(externalLink(result.title || url, url));
    else body.append(node("strong", result.title || result.url));
    if (result.dateWarning || result.publishedDate)
      body.append(
        node(
          "small",
          t(result.dateWarning) || displayTime(result.publishedDate),
        ),
      );
    if (result.text) body.append(markdownBody(result.text));
  }
  for (const id of e.cases ?? []) {
    const link = node("a", library.title(id) ?? t("Earlier case") + " " + id);
    link.href = caseHash(id);
    body.append(link);
  }
  if (e.locator && !media) body.append(node("small", e.locator));
  const detail = result ? reportDetail(e) : e.detail;
  if (!media && detail && detail !== e.title && !e.results?.length)
    body.append(
      e.type === "report"
        ? reportBody(detail)
        : e.type === "source" || e.actor === "investigator"
          ? markdownBody(detail)
          : node("p", detail),
    );
  if (e.type === "report" && current && byId(e.id) === e) {
    const prose = body.querySelector(".report-body");
    if (prose) annotateAnswer(prose, current.events, citation);
  }
  return title;
}
function inspect(e) {
  const branch = thread(current.events, e.id);
  $("expand").textContent = expanded.has(branch)
    ? t("Collapse branch")
    : t("Expand branch");
  const body = $("inspector");
  if (body.dataset.event !== e.id) $("detail").scrollTop = 0;
  body.dataset.event = e.id;
  body.tabIndex = -1;
  $("detail").hidden = false;
  $("connections").hidden = !inspectContents(body, e);
  body.querySelector("h3").id = "detail-title";
  body.querySelector("h3").after(pinAction(e.id, panel));
}
function inspectContents(body, e) {
  renderInspector(
    body,
    e,
    numbers.get(e.id),
    byId(e.parent),
    $("compose").hidden ? undefined : (text) => prepareCorrection(e.id, text),
  );
  if (
    !$("compose").hidden &&
    e.type === "question" &&
    current.status === "running" &&
    e.status !== "stopped"
  ) {
    const stop = button(t("Stop this thread"), () =>
      send(stop, { action: "stop", target: e.id }),
    );
    body.append(stop);
  }
  const affected = impact(current.events, e.id);
  if (affected.length)
    body.append(
      node("small", t("Affected conclusions")),
      ...affected.map(chip),
    );

  const linked = connections(current.events, e.id);
  for (const item of linked.filter(
    (item) =>
      item.label === "Evidence" ||
      item.label === "Used in" ||
      (camera.projection && item.label === "From" && cards[item.id]),
  ))
    body.append(node("small", t(item.label)), chip(item.id));
  return linked.length;
}
$("connections").onclick = () => showConnections(selected);
function showConnections(id) {
  $("relations-title").textContent = eventTitle(byId(id), t);
  $("relationships").replaceChildren(
    ...connections(current.events, id).flatMap((r) => [
      node("small", t(r.label)),
      chip(r.id),
    ]),
  );
  $("relations").showModal();
}
$("close-relations").onclick = () => $("relations").close();
$("branches-toggle").onclick = () => {
  allBranches = !expanded.size;
  expanded.clear();
  draw();
  if (selected && !cards[selected]) select(thread(current.events, selected));
  else if (selected) detail();
};
$("expand").onclick = () => {
  allBranches = false;
  const branch = thread(current.events, selected);
  if (expanded.has(branch)) expanded.delete(branch);
  else expanded.add(branch);
  draw();
  if (!$("node-" + selected)) select(branch);
  else detail();
};
$("activity").onclick = () => {
  activity = !activity;
  $("activity").setAttribute("aria-pressed", activity);
  notes();
};
const panel = $("detail"),
  panelHome = panel.parentNode;
let returnChip;
function closeReference() {
  if (!report.contains(panel)) return;
  panel.removeAttribute("popover");
  panelHome.append(panel);
  select(null);
  if (report.open) returnChip?.focus({ preventScroll: true });
  hidePreview();
  returnChip = undefined;
}
report.addEventListener("close", () => {
  hidePreview();
  pinned.clear(report);
  closeReference();
});
report.addEventListener("cancel", (event) => {
  if (!report.contains(panel)) return;
  event.preventDefault();
  closeReference();
});
$("dismiss").onclick = () => {
  if (report.contains(panel)) return closeReference();
  const id = selected;
  select(null);
  $("node-" + id)?.focus({ preventScroll: true });
};
$("clear").onclick = () => {
  target = message.value ? null : undefined;
  select(null);
};
const allowMotion = matchMedia("(prefers-reduced-motion: no-preference)");
const navigateSky = homeSky(document.querySelector("canvas.sky"), allowMotion);
let messageResize;
function sizeMessage() {
  const start = message.offsetHeight;
  messageResize?.cancel();
  message.style.height = "auto";
  if (message.value && message.clientWidth)
    message.style.height = message.scrollHeight + "px";
  const end = message.offsetHeight;
  if (start && end && start !== end && allowMotion.matches) {
    messageResize = message.animate(
      { height: [start + "px", end + "px"] },
      { duration: 160, easing: "ease-out" },
    );
  }
}
let messageWidth;
new ResizeObserver(([entry]) => {
  const width = entry.contentRect.width;
  if (width === messageWidth) return;
  messageWidth = width;
  sizeMessage();
}).observe(message);
message.oninput = () => {
  sizeMessage();
  if (!message.value) {
    target = undefined;
    detail();
  } else if (target === undefined) target = selected ?? null;
  syncTarget();
};
function send(control, payload) {
  if (current.readOnly) return;
  const n = revision;
  return operation(control, async () => {
    const response = await api(caseUrl(current.id), payload);
    if (n !== revision) return;
    if (payload.text && message.value.trim() === payload.text) {
      message.value = "";
      sizeMessage();
      target = undefined;
    }
    if (response.revision >= current.revision) render(response);
  });
}
$("compose").onsubmit = (e) => {
  e.preventDefault();
  const text = message.value.trim();
  if (!text) return;
  let ids;
  try {
    ids = references(current.events, text);
  } catch (e) {
    error(e.message);
    return;
  }
  send($("send"), {
    action: "message",
    text,
    target: ids[0] ?? (target === undefined ? selected : target) ?? undefined,
  });
};
$("run").onclick = () =>
  send(
    $("run"),
    current.status === "running"
      ? { action: "pause" }
      : { action: "resume", budget: budget ?? null },
  );
$("change-budget").onclick = () => {
  const sheet = $("budget-sheet");
  const owner = revision;
  $("amount").value = budget ?? "";
  sheet.returnValue = "";
  sheet.onclose = () => {
    if (sheet.returnValue !== "apply" || owner !== revision) return;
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
$("copy-report").onclick = async () => {
  try {
    await navigator.clipboard.writeText(reportText(current, t));
    $("copy-status").textContent = t("Copied");
  } catch {
    $("copy-status").textContent = t(
      "Copy failed. Select the report text to copy it manually.",
    );
  }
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
const toolbar = document.querySelector("#example .graph-controls");
const layoutRow = toolbar.querySelector(".control-row");
const viewRow = document.createElement("div");
viewRow.className = layoutRow.className = "control-row graph-pair";
layoutRow.after(viewRow);
// Use the free space beside the tools only when the complete group fits.
const notesSlot = $("notes").closest(".notes-slot");
const alignTools = new ResizeObserver(() => {
  const inset = parseFloat(getComputedStyle(toolbar).paddingLeft);
  const status = $("status");
  const spare = (toolbar.parentElement.clientWidth - toolbar.offsetWidth) / 2;
  const left =
    status.parentElement === $("case-summary") ? status.offsetWidth + inset : 0;
  const right = $("notes").hidden ? 0 : notesSlot.offsetWidth + inset;
  const shift = Math.max(0, right - spare);
  const beside = spare - shift >= left;
  toolbar.style.setProperty("--shift", (beside ? -shift : 0) + "px");
  $("example").toggleAttribute("data-side-log", beside && right > 0);
  $("example").toggleAttribute(
    "data-side-verdict",
    spare >= left && toolbar.offsetHeight >= status.offsetHeight,
  );
});
for (const item of [toolbar, toolbar.parentElement, $("status"), $("notes")])
  alignTools.observe(item);
for (const id of ["open-investigation", "open-evidence"]) {
  const button = $(id);
  viewRow.append(button);
  button.onclick = () => {
    const evidence = id === "open-evidence";
    if (Boolean(camera.projection) === evidence) return;
    camera.projection = evidence;
    camera.held = false;
    draw();
    if (selected && !cards[selected]) select(null);
  };
}
$("view-knowledge").onclick = () => {
  replay.pause();
  hidePreview();
  knowledge.show(current, t, numbers);
};

const translateKey = (key) => t(key);
const getRevision = () => revision,
  getCase = () => current;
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
