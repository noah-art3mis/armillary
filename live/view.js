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
  $("#methodology").hidden = !method;
  $("#workbench").hidden = method;
}
window.addEventListener("hashchange", readRoute);
readRoute();
$("#trace").remove();
$("#skip").remove();
$("#open-report").hidden = true;
$("#open-report").textContent = "Open report";

const heading = el("div", null, "case");
heading.innerHTML = '<div role="status"></div>';
$("header nav").before(heading);
const claim = el("h2", null, "claim-text");
$(".graph-controls").prepend(claim);
const reportBody = $("#verification");
$("#report-title").nextElementSibling.remove();
$("#report-title").nextElementSibling.remove();
reportBody.nextElementSibling.remove();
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
function drawGraph() {
  previewCard.clear();
  const previous = canvas?.snapshot();
  canvas?.destroy();
  canvas = graph(map, inspect, dismiss, records, previous);
  previewCard.bind(records);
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
    if (report.open && reportBody.contains(b)) returnChip = b;
    inspect(id);
  };
  return b;
}
function inspect(id, manual = true) {
  previewCard.clear();
  if (manual) {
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
  canvas.select(id);
  renderDetail(id, manual);
}
function renderDetail(id, manual = false) {
  const item = records[id],
    title = el("code", item.code + " · " + item.label + " · " + item.date);
  title.id = "detail-title";
  inspector.replaceChildren(title, el("blockquote", item.detail));
  if (item.stance || item.verdict) {
    const tag = el("span", item.verdict ?? item.stance, "assessment");
    tag.dataset.assessment = tag.textContent;
    inspector.append(tag);
  }
  if (item.skills)
    inspector.append(el("div", item.skills.join(" · "), "skill-tag"));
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
  const focus = document.activeElement;
  const region = focus.closest(".map, #conversation");
  const focusId = focus.dataset.node;
  if (following) cursor = events.length - 1;
  const history = events.slice(0, cursor + 1);
  const last = history.at(-1);
  if (!last) return;
  const result = last.report;
  follow.hidden = cursor === events.length - 1;
  claim.textContent = events[0].text;
  if (data?.circulation) {
    const { by, description, url } = data.circulation;
    const date = new Intl.DateTimeFormat("en-GB", {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(new Date(by));
    const link = el("a", description + " · Circulating by " + date);
    link.href = url;
    link.target = "_blank";
    link.rel = "noreferrer";
    link.className = "circulation";
    claim.append(link);
  }
  const state = $(".case [role=status]");
  document.body.dataset.verdict = result?.verdict ?? "";
  if (result) {
    state.replaceChildren(el("strong", result.verdict));
  } else
    state.textContent =
      data && last.type !== "failed"
        ? "Saved investigation"
        : status[last.type];
  const view = presentation(graphData(history, result), history, result);
  records = view.records;
  drawers.index(records);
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
  notes.replaceChildren();
  for (const [id, item] of Object.entries(records).reverse()) {
    const line = el("p", null, "entry");
    line.append(chip(id));
    if (item.skills)
      line.append(el("span", item.skills.join(" · "), "skill-tag"));
    line.append(el("span", item.detail));
    if (item.note) line.append(el("div", item.note));
    notes.append(line);
  }
  notes.scrollTop = scroll;
  $("#open-report").hidden = !result;
  if (!result) report.close();
  else {
    $("#report-title").textContent = result.verdict;
    reportBody.replaceChildren(el("p", result.origin ?? "Origin unresolved"));
    result.facts.forEach((f, i) => {
      const p = el("p", f.text + " ");
      if (f.status !== "checked" || !f.citations.length)
        p.className = "unresolved";
      p.append(chip("fact-" + i));
      f.citations.forEach((c, j) => p.append(chip("citation-" + i + "-" + j)));
      reportBody.append(p);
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
  events = timeline(data);
  following = true;
  selected = null;
  $("#start").hidden = true;
  heading.hidden = false;
  $("#example").hidden = false;
  download.hidden = false;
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
$("#menu").prepend(play, follow, download);
if (offline) {
  $("#start").hidden = false;
  $("#source-toggle").hidden = $("#show-example").hidden = true;
  heading.hidden = $("#example").hidden = true;
  const embedded = $("#recording");
  if (embedded) showArchive(loadArchive(JSON.parse(embedded.textContent)));
  installImport(showArchive);
} else {
  const stream = new EventSource("events");
  stream.onopen = () => {
    connected = true;
    if (following && events.length) render();
  };
  stream.onmessage = ({ data: raw }) => {
    const event = JSON.parse(raw);
    if (event.archive) {
      const previous = selected;
      showArchive(loadArchive(event.archive));
      if (previous && records[previous]) inspect(previous);
    } else {
      events.push(event);
      if (following) render();
    }
    if (event.type === "report" || event.type === "failed") stream.close();
  };
  stream.onerror = () => {
    connected = false;
    $("#node-claim")?.setAttribute("aria-busy", "false");
    $(".case [role=status]").textContent = "Reconnecting…";
  };
}
