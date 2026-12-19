import { loadArchive, timeline, graphData } from "./archive.js";
import { graph } from "../prototype/graph.js";
import { report } from "../prototype/workbench.js";
import { installDrawers } from "../prototype/drawers.js";
const compact = matchMedia("(max-width: 959px)");
import { presentation, positions } from "./layout.js";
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
$("#start").remove();
$("#example").hidden = false;
$("#download").remove();
$(".method-link").remove();
$("#trace").remove();
$("#skip").remove();
$("#open-report").hidden = true;
$("#open-report").textContent = "Open report";
$(".graph-controls").append($("#open-report"));
const heading = el("div", null, "case");
heading.innerHTML = '<h2></h2><small role="status"></small>';
$("#example").before(heading);
const reportBody = $("#verification");
$("#report-title").nextElementSibling.remove();
$("#report-title").nextElementSibling.remove();
reportBody.nextElementSibling.remove();
const bar = el("div", null, "timeline");
bar.innerHTML =
  '<label for="position">Timeline</label><input type="range" id="position" min="0" max="0" value="0"><button>Follow live</button>';
heading.after(bar);
const range = $("#position"),
  follow = bar.querySelector("button");
let canvas,
  records = {};
const drawers = installDrawers(chip, {}, []);
if (!compact.matches) $("#notes-toggle").click();
function dismiss() {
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
  b.onclick = () => inspect(id);
  return b;
}
function inspect(id, manual = true) {
  if (manual) pause();
  if (report.open) report.close();
  if (manual) drawers.reveal(id);
  drawers.select(id);
  selected = id;
  canvas.select(id);
  const item = records[id],
    title = el("code", item.code + " · " + item.label + " · " + item.date);
  title.id = "detail-title";
  inspector.replaceChildren(title, el("blockquote", item.detail));
  if (item.skills)
    inspector.append(el("div", item.skills.join(" · "), "skill-tag"));
  if (item.note) inspector.append(el("p", item.note));
  if (item.url) {
    const link = el("a", item.url),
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
  for (const key of item.links) related.append(chip(key));
  inspector.append(related);
  $("#connections").onclick = () => (related.hidden = !related.hidden);
  $("#reference-status").textContent = "";
  $("#copy-id").onclick = async () => {
    try {
      await navigator.clipboard.writeText(
        [id, item.detail, item.url].filter(Boolean).join("\n"),
      );
      $("#reference-status").textContent = "Copied";
    } catch {
      $("#reference-status").textContent =
        "Couldn’t copy. Select the text manually.";
    }
  };
  detail.hidden = false;
  detail.scrollTop = 0;
  if (manual) detail.scrollIntoView({ block: "nearest" });
}
let connected = true;
let events = [];
let following = true,
  selected = null;
range.oninput = () => {
  pause();
  following = false;
  selected = null;
  render();
};
follow.onclick = () => {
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
  range.max = events.length - 1;
  if (following) range.value = range.max;
  const history = events.slice(0, Number(range.value) + 1);
  const last = history.at(-1);
  if (!last) return;
  const result = last.report;
  follow.disabled = following;
  $("h2").textContent = events[0].text;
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
    $("h2").append(link);
  }
  $(".case [role=status]").textContent = result
    ? result.verdict +
      " · " +
      (last.needsRevision ? "Needs review" : "Self-checked")
    : data && last.type !== "failed"
      ? "Saved investigation"
      : status[last.type];
  const view = presentation(graphData(history, result), history, result);
  records = view.records;
  drawers.index(records);
  const { layouts, levels } = positions(view.rows, compact.matches ? 2 : 3);
  map.style.setProperty("--depth", levels * 178 + "px");
  canvas?.destroy();
  canvas = graph(map, inspect, dismiss, records, layouts);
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
    reportBody.replaceChildren(
      el("small", last.needsRevision ? "Needs review" : "Self-checked"),
      el("p", result.origin ?? "Origin unresolved"),
    );
    result.facts.forEach((f, i) => {
      const p = el("p", f.text + " ");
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
const controls = bar;
const open = el("button", "Open JSON");
const download = el("button", "Save JSON");
const file = el("input");
file.id = "archive-file";
file.type = "file";
file.accept = ".json,application/json";
file.hidden = true;
const play = el("button", "Replay");
const error = el("p");
error.setAttribute("role", "alert");
$(".case").after(error);
let data = null,
  frame = null;
function pause() {
  cancelAnimationFrame(frame);
  frame = null;
  play.textContent = "Replay";
}
function load(input) {
  const restored = loadArchive(input);
  pause();
  data = restored;
  events = timeline(data);
  following = true;
  selected = null;
  error.textContent = "";
  $("#example").hidden = false;
  download.hidden = false;
  play.hidden = false;
  follow.textContent = "End";
  render();
}
open.onclick = () => file.click();
file.onchange = async () => {
  const chosen = file.files[0];
  if (!chosen) return;
  file.value = "";
  try {
    load(JSON.parse(await chosen.text()));
  } catch {
    error.textContent =
      "Couldn’t open this investigation. Check the file and its version.";
  }
};
download.onclick = () => {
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
  if (frame !== null) {
    pause();
    return;
  }
  following = false;
  selected = null;
  if (range.value === range.max)
    range.value = events.findIndex((e) => e.type === "start");
  const offset = Date.parse(events[Number(range.value)].at) - performance.now();
  play.textContent = "Pause";
  render();
  function step(now) {
    let i = Number(range.value);
    while (events[i + 1] && Date.parse(events[i + 1].at) <= now + offset) i++;
    if (i !== Number(range.value)) {
      range.value = i;
      render();
    }
    if (i === events.length - 1) pause();
    else frame = requestAnimationFrame(step);
  }
  frame = requestAnimationFrame(step);
};
download.hidden = true;
play.hidden = true;
controls.prepend(download);
bar.insertBefore(play, follow);
if (offline) {
  controls.prepend(open, file);
  $("#example").hidden = true;
  $("h2").textContent =
    "Open an Armillary investigation JSON file to replay it.";
  const embedded = $("#recording");
  if (embedded) load(JSON.parse(embedded.textContent));
} else {
  const stream = new EventSource("events");
  stream.onopen = () => {
    connected = true;
    if (following && events.length) render();
  };
  stream.onmessage = ({ data: raw }) => {
    const event = JSON.parse(raw);
    if (event.archive) {
      const pinned = following ? null : Number(range.value);
      const previous = selected;
      load(event.archive);
      selected = previous;
      if (pinned !== null) {
        following = false;
        range.value = pinned;
      }
      render();
    } else {
      events.push(event);
      if (following) render();
      else range.max = events.length - 1;
    }
    if (event.type === "report" || event.type === "failed") stream.close();
  };
  stream.onerror = () => {
    connected = false;
    $("#node-claim")?.setAttribute("aria-busy", "false");
    $(".case [role=status]").textContent = "Reconnecting…";
  };
}
