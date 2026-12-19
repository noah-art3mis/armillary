import { loadArchive, timeline } from "./archive.js";
import original from "../prototype/assets/original.svg";
import horizon from "../prototype/assets/horizon.svg";
const $ = (selector) => document.querySelector(selector);
const el = (tag, text, cls) => {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  if (cls) e.className = cls;
  return e;
};
$("#theme").onchange = () =>
  document.body.classList.toggle("antares", $("#theme").value === "Antares");
$("#logo").onchange = () =>
  ($("#symbol").innerHTML =
    $("#logo").value === "Original" ? original : horizon);
$("#logo").onchange();
$("form").remove();
$("dialog").remove();
$(".case").innerHTML = '<h2></h2><small role="status"></small>';
const map = $(".map"),
  inspector = $("#inspector"),
  notes = $("#conversation"),
  report = $("#report");
report.replaceChildren();
const bar = el("div", null, "controls timeline");
bar.innerHTML =
  '<label for="position">Timeline</label><input type="range" id="position" min="0" max="0" value="0"><button>Follow live</button>';
map.after(bar);
const range = $("#position"),
  follow = bar.querySelector("button");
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
  const items = [];
  function add(label, text, kind, parent, time, extra) {
    const item = { id: items.length, label, text, kind, parent, time, extra };
    items.push(item);
    return item;
  }
  const root = add("Claim", events[0].text, 0, null, events[0].at);
  const web = history
    .filter((e) => e.type === "web")
    .map((e) =>
      add(
        e.search ? "Search" : "Web activity",
        e.text || "No details for this web action",
        1,
        root,
        e.at,
      ),
    );
  const facts = (result?.facts || []).map((f) => {
    const fact = add("Fact", f.text, 4, root, last.at, f);
    fact.sources = f.citations.map((c) =>
      add(
        new URL(c.url).hostname.replace(/^www\./, ""),
        c.quote,
        2,
        fact,
        last.at,
        c,
      ),
    );
    return fact;
  });
  const rows = Math.max(
    web.length,
    facts.reduce((n, f) => n + Math.max(1, f.sources.length), 0),
    1,
  );
  const height = Math.max(330, rows * 92);
  map.style.height = height + "px";
  const pos = (item, x, y) => {
    item.x = x;
    item.y = y;
  };
  pos(root, web.length ? 35 : 18, height / 2);
  web.forEach((w, i) => pos(w, 10, ((i + 0.5) * height) / web.length));
  let row = 0;
  for (const f of facts) {
    const count = Math.max(1, f.sources.length);
    pos(f, 59, ((row + count / 2) * height) / rows);
    f.sources.forEach((s, i) => pos(s, 86, ((row + i + 0.5) * height) / rows));
    row += count;
  }
  if (!web.length && !facts.length) pos(root, 50, height / 2);
  const svg = map.querySelector("svg");
  svg.replaceChildren();
  svg.removeAttribute("viewBox");
  const current = items[selected] ?? facts[0] ?? web.at(-1) ?? root;
  function select(item, manual = true) {
    if (manual) selected = item.id;
    for (const e of document.querySelectorAll("[data-node]"))
      e.setAttribute("aria-pressed", e.dataset.node === String(item.id));
    inspector.replaceChildren(
      el("small", item.label + " · " + item.time.slice(11, 19) + " UTC"),
      el("blockquote", item.text),
    );
    if (item.kind === 4)
      inspector.append(
        el("b", item.extra.status),
        el("p", item.extra.challenge),
      );
    if (item.kind === 2) {
      const link = el("a", item.extra.url);
      const url = new URL(item.extra.url);
      url.hash =
        url.hash.split(":~:")[0] +
        ":~:text=" +
        encodeURIComponent(item.text).replaceAll("-", "%2D");
      link.href = url.href;
      link.target = "_blank";
      link.rel = "noreferrer";
      inspector.append(link);
    }
    for (const s of item.sources || []) inspector.append(chip(s));
  }
  function chip(item) {
    const c = el(
      "button",
      item.label + " " + String(item.id + 1).padStart(2, "0"),
      "chip",
    );
    c.dataset.node = item.id;
    c.onclick = () => select(item);
    return c;
  }
  const previous = map.querySelectorAll(".point");
  const buttons = items.map((item) => {
    if (item.parent) {
      const line = document.createElementNS(svg.namespaceURI, "line");
      for (const [key, val] of Object.entries({
        x1: item.parent.x + "%",
        x2: item.x + "%",
        y1: item.parent.y,
        y2: item.y,
      }))
        line.setAttribute(key, val);
      line.dataset.kind = item.kind;
      svg.append(line);
    }
    const button = el("button", null, "point");
    button.dataset.kind = item.kind;
    button.dataset.node = item.id;
    button.style.left = item.x + "%";
    button.style.top = item.y + "px";
    button.append(
      el("strong", String(item.id + 1).padStart(2, "0")),
      el("small", item.label),
    );
    button.onclick = () => select(item);
    button.title = item.text;
    if (
      !previous[item.id] &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      button.animate(
        [{ scale: 0.75, opacity: 0 }, { scale: 1.08 }, { scale: 1 }],
        { duration: 420 },
      );
    return button;
  });
  map.replaceChildren(svg, ...buttons);
  notes.replaceChildren();
  for (const item of [root, ...web].reverse()) {
    const note = el("div", null, "entry");
    note.append(
      chip(item),
      el("small", item.time.slice(11, 19) + " UTC"),
      el("div", item.text),
    );
    notes.append(note);
  }
  report.hidden = !result;
  if (result) {
    report.replaceChildren(el("h3", result.verdict));
    for (const f of facts) {
      const p = el("p");
      p.append(
        chip(f),
        el("small", f.extra.status + " "),
        document.createTextNode(f.text),
      );
      report.append(p);
    }
  }
  select(current, false);
  if (region && focusId)
    region
      .querySelector('[data-node="' + focusId + '"]')
      ?.focus({ preventScroll: true });
}
const offline = document.body.hasAttribute("data-offline");
const controls = $("header .controls");
const open = el("button", "Open JSON");
const download = el("button", "Save JSON");
const file = el("input");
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
  $(".work").hidden = false;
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
  $(".work").hidden = true;
  $("h2").textContent =
    "Open an Armillary investigation JSON file to replay it.";
  const embedded = $("#recording");
  if (embedded) load(JSON.parse(embedded.textContent));
} else {
  const stream = new EventSource("events");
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
    $(".case [role=status]").textContent = "Reconnecting…";
  };
}
