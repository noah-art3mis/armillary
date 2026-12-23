import { publisher } from "./threads.js";
import { trail } from "./trail.js";
import { sourceRow } from "./submission.js";
import { installShare } from "./share-view.js";
import { readLink } from "./share.js";
import { investigationLog } from "./log.js";
import { reader } from "./reader.js";
import { showMethodology } from "../prototype/methodology.js";
import { nodePreview } from "../prototype/preview.js";
import { installImport } from "./import.js";
import { loadArchive, timeline, graphData } from "./archive.js";
import { graph } from "../prototype/graph.js";
import { report } from "../prototype/workbench.js";
import { installDrawers } from "../prototype/drawers.js";
const compact = matchMedia("(max-width: 959px)");
import { presentation } from "./layout.js";
const $ = (s) => document.querySelector(s);
const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
const map = $(".map"),
  inspector = $("#inspector"),
  detail = $("#detail"),
  notes = $("#conversation");
document.body.classList.add("investigation");
$(".map").style.removeProperty("--card-width");
$("#start").hidden = true;
$("#example").hidden = false;
$("#download").remove();
function readRoute() {
  const method = location.hash === "#methodology";
  $("#menu").hidePopover();
  const returning = !$("#methodology").hidden && !method;
  previewCard.clear();
  showMethodology(method);
  $("#workbench").hidden = method;
  if (returning) render();
}
$("#close-relations").onclick = () => $("#relations").close();
$("#trace").remove();
$("#skip").remove();
$("#open-report").hidden = true;
$("#open-report").textContent = "Open report";

const heading = el("div", null, "case");
heading.innerHTML = '<div role="status"></div>';
$("header nav").before(heading);
const claim = el("blockquote", null, "claim-text");

const reportBody = $("#verification");
$("#report-title").nextElementSibling.remove();
$("#report-title").nextElementSibling.remove();
reportBody.nextElementSibling.remove();
const summary = el("div");
summary.id = "report-summary";
reportBody.before(summary);
summary.append(claim);
function menuItem(label, path) {
  const button = el("button");
  button.innerHTML =
    '<svg aria-hidden="true" viewBox="0 0 24 24"><path/></svg><span></span>';
  button.querySelector("path").setAttribute("d", path);
  button.lastChild.textContent = label;
  return button;
}
const follow = menuItem("End", "M5 5l11 7-11 7zM19 5v14");
let cursor = 0;
let canvas,
  records = {};
const drawers = installDrawers(chip, {}, []);
if (!compact.matches) $("#notes-toggle").click();
const previewCard = nodePreview(detail, renderDetail);
const camera = {
  held: false,
  hold() {
    camera.held = true;
    follow.hidden = false;
  },
};
let cards = {},
  focusTarget = new Map();
function drawGraph() {
  previewCard.clear();
  const previous = canvas?.snapshot();
  canvas?.destroy();
  canvas = graph(map, inspect, dismiss, cards, previous, camera);
  previewCard.bind(cards);
}
const home = detail.parentElement;
let returnChip;
function closeDrawer() {
  if (!report.contains(detail)) return;
  if (detail.matches(":popover-open")) detail.hidePopover();
  detail.removeAttribute("popover");
  home.append(detail);
  dismiss();
  if (report.open) returnChip?.focus({ preventScroll: true });
  returnChip = null;
}
report.addEventListener("close", closeDrawer);
$("#open-report").addEventListener(
  "click",
  () => delete $("#open-report").dataset.ready,
);
report.addEventListener("cancel", (e) => {
  if (report.contains(detail)) {
    e.preventDefault();
    closeDrawer();
  }
});
function dismiss() {
  previewCard.clear();
  if (report.contains(detail)) return closeDrawer();
  detail.hidden = true;

  selected = null;
  canvas?.select(null);
}
$("#dismiss").onclick = dismiss;
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !document.querySelector(":modal,:popover-open")) {
    if (drawers.escape(detail.hidden)) return;
    else dismiss();
  }
});
function chip(id) {
  const node = records[id],
    b = el("button", node.code + " " + node.label, "chip");
  b.dataset.node = id;
  b.onclick = () => {
    if (report.open && (reportBody.contains(b) || summary.contains(b)))
      returnChip = b;
    inspect(id);
  };
  return b;
}
function inspect(id, manual = true) {
  previewCard.clear();
  if (manual) {
    camera.hold();
    pause();
  }
  if (report.open) {
    if (!report.contains(detail)) {
      detail.popover = "manual";
      report.append(detail);
    }
  } else if (manual) drawers.reveal(id);
  drawers.select(id);
  selected = id;
  canvas.select(focusTarget.get(id) ?? id);
  renderDetail(id, manual);
}

function renderDetail(id, manual = false) {
  const item = records[id],
    title = el("code", item.code + " · " + item.kindName);
  title.id = "detail-title";
  inspector.replaceChildren(title);
  if (!item.url || item.detail !== new URL(item.url).hostname)
    inspector.append(el("blockquote", item.detail));
  if (item.stance || item.verdict) {
    const tag = el("span", item.assessment, "assessment");
    tag.dataset.assessment = item.verdict ?? item.stance;
    inspector.append(tag);
  }
  if (item.skills && !["Action", "Evidence", "Fact-check"].includes(item.kind))
    inspector.append(el("div", item.skills.join(" · "), "skill-tag"));
  if (item.inactive) inspector.append(el("strong", item.inactive));
  else if (item.review) inspector.append(el("p", item.review));
  if (item.capture) inspector.append(el("p", item.capture));
  if (item.note) inspector.append(el("p", item.note));
  if (item.url) {
    const link = el("a", new URL(item.url).hostname + " ↗"),
      url = new URL(item.url);
    if (id.startsWith("citation-"))
      url.hash =
        url.hash.split(":~:")[0] +
        ":~:text=" +
        encodeURIComponent(item.detail).replaceAll("-", "%2D");
    link.href = url.href;
    link.target = "_blank";
    link.rel = "noreferrer";
    inspector.append(link);
  }
  const card = cards[id];
  const t = reader(data?.report, data?.plan.language, events[0]?.text).t;
  if (id === "claim" && data?.plan.submittedText)
    inspector.append(
      el("h4", t("Source")),
      el("blockquote", data.plan.submittedText),
    );
  function step(label, key) {
    const p = el("p", t(label) + " ");
    const link = chip(key);
    if (records[key].url)
      link.textContent =
        records[key].code +
        " " +
        (item.url && publisher(item.url) === publisher(records[key].url)
          ? new URL(records[key].url).pathname
          : publisher(records[key].url));
    p.append(link);
    inspector.append(p);
  }
  for (const key of card?.sources ?? []) step("Evidence", key);
  for (const hop of card?.via ?? [])
    step(hop.type === "cites" ? "Cited by" : "Found via", hop.id);
  for (const hop of card?.leads ?? [])
    step(hop.type === "cites" ? "Cites" : "Led to", hop.id);
  for (const key of card?.quotes ?? []) {
    if (key !== id)
      inspector.append(el("blockquote", records[key].detail), chip(key));
  }
  const related = el("div");
  related.hidden = true;
  related.id = "related";
  for (const key of item.links) related.append(chip(key));
  inspector.append(related);
  const toggle = $("#connections");
  toggle.setAttribute("aria-controls", "related");
  toggle.setAttribute("aria-expanded", "false");
  toggle.onclick = () => {
    related.hidden = !related.hidden;
    toggle.setAttribute("aria-expanded", !related.hidden);
  };
  detail.hidden = false;
  if (report.open && !detail.matches(":popover-open")) detail.showPopover();
  detail.scrollTop = 0;
  if (report.open) $("#dismiss").focus({ preventScroll: true });
  else if (manual) detail.scrollIntoView({ block: "nearest" });
}
let connected = true;
let events = [];
let following = true,
  selected = null;
follow.onclick = () => {
  camera.held = false;
  $("#menu").hidePopover();
  pause();
  following = true;
  selected = null;
  render();
};
const status = {
  claim: "Waiting for Enter in the terminal",
  start: "Investigating",
  working: "Web activity",
  web: "Investigating",
  skill: "Investigating",
  failed: "Investigation failed",
};
function render() {
  // Keep collecting events while the methodology owns the inspector.
  if (!$("#methodology").hidden) return;
  const focus = document.activeElement;
  const region = focus.closest(".map, #conversation");
  const focusId = focus.dataset.node;
  if (following) cursor = events.length - 1;
  const history = events.slice(0, cursor + 1);
  const last = history.at(-1);
  if (!last) return;
  const result = last.report;
  const locale = reader(
    data?.report ?? result,
    data?.plan.language ?? events[0].language,
    events[0].text,
  );
  const { t } = locale;
  report.lang = locale.language;
  reset.lastChild.textContent = t("Reset");
  for (const [id, key] of Object.entries({
    "open-report": "Open report",
    "copy-report": "Copy report",
    "dismiss-report": "Dismiss",
    "log-tab": ["en", "pt"].includes(locale.code) ? "Log" : "Investigation log",
    connections: "Connections",
    "nodes-tab": "Nodes",
    "notes-title": "Investigation log",
    "notes-toggle": "Investigation log",
  })) {
    const control = $("#" + id);
    if (control.querySelector("svg")) control.lastChild.textContent = t(key);
    else control.textContent = t(key);
  }
  follow.hidden = !camera.held && cursor === events.length - 1;
  claim.textContent = result?.claim ?? events[0].text;
  const state = $(".case [role=status]");
  document.body.dataset.verdict = result?.verdict ?? "";
  if (result) {
    state.replaceChildren(
      el(
        "strong",
        t(
          result.verdict === "Conflicting Evidence/Cherrypicking"
            ? "Conflicting"
            : result.verdict,
        ),
      ),
    );
  } else
    state.textContent =
      data && last.type !== "failed"
        ? t("Saved investigation")
        : t(status[last.type]);
  const model = graphData(history, result);
  const view = presentation(model, history, result, locale);
  records = view.records;
  if (result)
    result.facts.forEach((f, i) =>
      f.citations.forEach((c, j) => {
        const match = data?.metrics.quoteMatches?.[i]?.[j];
        records["citation-" + i + "-" + j].capture = t(
          match === true
            ? "Quote found"
            : match === false
              ? "Quote not found"
              : "No saved text to compare",
        );
      }),
    );
  const visible = trail(records, model.edges, Boolean(result));
  cards = visible.cards;
  focusTarget = visible.focus;
  drawers.index(cards);
  drawGraph();
  $("#node-claim").setAttribute(
    "aria-busy",
    String(
      !offline &&
        !data &&
        connected &&
        following &&
        ["start", "working", "web", "skill"].includes(last.type),
    ),
  );
  if (selected && records[selected]) inspect(selected, false);
  else dismiss();
  const scroll = notes.scrollTop;
  notes.replaceChildren(...investigationLog(history, records, chip, t));
  notes.scrollTop = scroll;
  $("#open-report").hidden = !result;
  if (!result) report.close();
  else {
    const title = $("#report-title");
    title.textContent = result.headline ?? "";
    title.hidden = !result.headline;
    const verdict = el("strong", t(result.verdict));
    const origin = el(
      "div",
      result.origin ?? t("Origin unresolved"),
      "report-origin",
    );
    summary.replaceChildren(
      el("span", t("Verdict")),
      verdict,
      el("span", t("Claim")),
      claim,
      el("span", t("Source")),
      sourceRow(data, events[0].text, chip, t),
      el("span", t("Origin")),
      origin,
    );
    reportBody.replaceChildren();
    if (result.summary) reportBody.append(el("p", result.summary));
    report.dataset.copied = t("Copied");
    report.dataset.copyError = t(
      "Couldn’t copy. Select and copy the report text.",
    );

    result.facts.forEach((f, i) => {
      const p = el("p", f.text + " ");
      if (f.status !== "checked" || !f.citations.length)
        p.className = "unresolved";
      p.append(chip("fact-" + i));
      f.citations.forEach((c, j) => p.append(chip("citation-" + i + "-" + j)));
      if (result.origin === f.text) origin.replaceChildren(p);
      else reportBody.append(p);
    });
  }
  if (region) {
    const dest =
      region === map
        ? document.getElementById(focus.id)
        : notes.querySelector('[data-node="' + focusId + '"]');
    dest?.focus({ preventScroll: true });
  }
}
compact.addEventListener("change", () => {
  drawers.hideAll();
  if (events.length) render();
});
const offline = document.body.hasAttribute("data-offline");
const reset = menuItem("Reset", "M4 10a8 8 0 1 1 1 7M4 4v6h6");
reset.id = "reset";
reset.onclick = () => {
  pause();
  stream?.close();
  data = null;
  camera.held = false;
  events = [];
  canvas?.destroy();
  canvas = null;
  records = {};
  map.querySelectorAll(".point,.edge").forEach((el) => el.remove());
  notes.replaceChildren();
  drawers.hideAll();
  dismiss();
  report.close();
  $("#menu").hidePopover();
  $("#start").hidden = false;
  $("#show-example").hidden = $("#source-toggle").hidden = true;
  $("#example").hidden =
    heading.hidden =
    download.hidden =
    play.hidden =
    follow.hidden =
    reset.hidden =
    $("#share").hidden =
      true;
  $("#import-error").textContent = "";
  if (location.hash)
    history.replaceState(null, "", location.pathname + location.search);
};
let stream;
const download = menuItem("Save JSON", "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5");
const play = menuItem("Replay", "M6 4l13 8-13 8z");
let data = null,
  frame = null;
function pause() {
  cancelAnimationFrame(frame);
  frame = null;
  play.lastChild.textContent = "Replay";
  play.querySelector("path").setAttribute("d", "M6 4l13 8-13 8z");
}
export function showArchive(restored) {
  pause();
  data = restored;
  installShare(
    $("#share"),
    $("#sharing"),
    data,
    reader(data.report, data.plan.language, data.events[0].text).t,
  );
  events = timeline(data);
  following = true;
  selected = null;
  $("#start").hidden = true;
  heading.hidden = false;
  $("#example").hidden = false;
  reset.hidden = download.hidden = false;
  play.hidden = false;
  render();
}
download.onclick = () => {
  $("#menu").hidePopover();
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  });
  const link = el("a");
  link.download = "investigation.json";
  link.href = URL.createObjectURL(blob);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href));
};
play.onclick = () => {
  $("#menu").hidePopover();
  if (frame !== null) {
    pause();
    return;
  }
  following = false;
  selected = null;
  if (cursor === events.length - 1)
    cursor = events.findIndex((e) => e.type === "start");
  const offset = Date.parse(events[cursor].at) - performance.now();
  play.lastChild.textContent = "Pause";
  play.querySelector("path").setAttribute("d", "M8 5v14M16 5v14");
  render();
  function step(now) {
    let i = cursor;
    while (events[i + 1] && Date.parse(events[i + 1].at) <= now + offset) i++;
    if (i !== cursor) {
      cursor = i;
      render();
    }
    if (i === events.length - 1) pause();
    else frame = requestAnimationFrame(step);
  }
  frame = requestAnimationFrame(step);
};
download.hidden = true;
play.hidden = true;
follow.hidden = true;
$("#menu").prepend(play, follow, download, reset);
installImport(showArchive);
window.addEventListener("hashchange", readRoute);
readRoute();
export function receive(event) {
  const reading =
    !$("#methodology").hidden ||
    selected ||
    document.activeElement.closest("#conversation,#node-index") ||
    document.querySelector(":modal");
  if (event.archive) {
    const previous = selected;
    showArchive(loadArchive(event.archive));
    if (!$("#methodology").hidden) selected = previous;
    else if (previous && records[previous]) inspect(previous);
  } else {
    events.push(event);
    if (following) render();
  }
  if (event.type === "report" && !event.restored && !report.open) {
    const button = $("#open-report");
    if (reading) button.dataset.ready = "";
    else button.click();
  }
}
if (document.body.hasAttribute("data-embedded")) {
  reset.hidden = true;
} else if (offline) {
  reset.hidden = true;
  $("#start").hidden = false;
  $("#source-toggle").hidden = $("#show-example").hidden = true;
  heading.hidden = $("#example").hidden = true;
  const embedded = $("#recording");
  if (location.hash.startsWith("#run="))
    readLink(location.hash)
      .then(showArchive)
      .catch(
        () =>
          ($("#import-error").textContent =
            "Couldn’t open this link. Ask for the full link or the JSON file."),
      );
  else if (embedded) showArchive(loadArchive(JSON.parse(embedded.textContent)));
} else {
  stream = new EventSource("events");
  stream.onopen = () => {
    connected = true;
    if (following && events.length) render();
  };
  stream.onmessage = ({ data: raw }) => {
    const event = JSON.parse(raw);
    receive(event);
    if (event.type === "report" || event.type === "failed") stream.close();
  };
  stream.onerror = () => {
    connected = false;
    $("#node-claim")?.setAttribute("aria-busy", "false");
    $(".case [role=status]").textContent = "Reconnecting…";
  };
}
