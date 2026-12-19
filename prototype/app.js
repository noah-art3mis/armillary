import { graph } from "./graph.js";
import { records, steps, loadNotes, trace } from "./session.js";
import original from "./assets/original.svg";
import horizon from "./assets/horizon.svg";
const $ = (id) => document.getElementById(id);
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const prefix = "armillary-airport-instruction:";
const savedMessage = $("storage").textContent;
let notes = [];
try {
  notes = Object.keys(localStorage)
    .filter((key) => key.startsWith(prefix))
    .sort()
    .flatMap((key) => loadNotes(localStorage.getItem(key)));
} catch {
  $("storage").textContent = "Simulation";
}
$("theme").onchange = () =>
  document.body.classList.toggle("antares", $("theme").value === "Antares");
$("logo").onchange = () => {
  $("symbol").innerHTML = $("logo").value === "Original" ? original : horizon;
};
$("logo").onchange();
const ids = Object.keys(records),
  trail = trace(records, "post");
const paint = graph(document.querySelector(".map"), followUp);
let timer,
  active = "main",
  visible = ids;
const drafts = new Map();
const form = document.querySelector("form");
const detail = $("detail");
function chip(id) {
  const el = document.createElement("button");
  el.className = "chip";
  el.textContent = records[id].label;
  el.dataset.node = id;
  el.onclick = () => followUp(id);
  return el;
}
for (const id of ["bulletin", "archive"]) $("verification").append(chip(id));
for (const id of trail) $("trail").append(chip(id));

const report = $("report");
$("open-report").onclick = () => {
  $("copy-status").textContent = "";
  report.showModal();
};
$("close-report").onclick = () => report.close();
$("copy-report").onclick = async () => {
  const text = Array.from(
    report.querySelectorAll("h3, small, p"),
    (el) => el.innerText,
  ).join("\n\n");
  try {
    await navigator.clipboard.writeText(text);
    $("copy-status").textContent = "Copied";
  } catch {
    $("copy-status").textContent =
      "Couldn’t copy. Select and copy the report text manually.";
  }
};

const sidebar = document.querySelector("aside");
function preview(chip) {
  const last = document.querySelector(".point.preview");
  if (chip && last === $("node-" + chip.dataset.node)) return;
  last?.classList.remove("preview");
  if (chip) $("node-" + chip.dataset.node).classList.add("preview");
}
sidebar.onpointermove = sidebar.onpointerover = (event) => {
  const target = event.target;
  preview(
    target.closest(".chip") || target.closest(".entry")?.querySelector(".chip"),
  );
};
sidebar.onpointerleave = () =>
  preview(sidebar.querySelector(".chip:focus-visible"));
sidebar.addEventListener("focusin", (event) =>
  preview(event.target.closest(".chip")),
);
sidebar.addEventListener("focusout", () => preview());
document.querySelector(".map").addEventListener("focusin", () => preview());

function renderNotes() {
  const box = $("conversation");
  const position = box.scrollTop;
  const focused = box.contains(document.activeElement)
    ? document.activeElement.dataset.entry
    : null;
  box.replaceChildren();
  function entry(id, text, time, key = id) {
    const line = document.createElement("div");
    line.className = "entry" + (id === active ? " selected" : "");
    line.append(
      chip(id),
      document.createTextNode((time ? time + " · " : "") + text),
    );
    line.firstChild.dataset.entry = key;
    box.append(line);
    if (key === focused) line.firstChild.focus({ preventScroll: true });
  }
  for (const id of visible) entry(id, records[id].note);
  for (const [index, n] of notes.entries())
    if (visible.includes(n.target))
      entry(n.target, n.text, n.time, String(index));
  box.scrollTop = position;
}
function select(id, animate = false) {
  drafts.set(active, $("prompt").value);
  active = id;
  $("prompt").value = drafts.get(id) || "";
  const item = records[id];
  paint(
    id,
    visible,
    trail.filter((k) => visible.includes(k)),
    animate,
  );
  form.querySelector("label").textContent =
    "Follow up on this node · " + item.label;
  const prefix = id === "message" ? "Earliest mention" : item.label;
  $("inspector").innerHTML =
    "<code>" +
    prefix +
    " · 12 May · " +
    item.time +
    " UTC</code><blockquote>" +
    item.detail +
    "</blockquote>" +
    item.note;
  if (id === "search" || id === "bulletin")
    $("inspector").innerHTML +=
      ' <a href="#bulletin/12-may/section-2">Bulletin · §2 ↗</a>';
  if (item.cites) $("inspector").append(" ", chip(item.cites));
  renderNotes();
  if (animate) $("conversation").scrollTop = $("conversation").scrollHeight;
}
function inspect(id) {
  clearTimeout(timer);
  visible = ids;
  $("skip").hidden = true;
  $("result").hidden = false;
  select(id);
}
function followUp(id) {
  if (report.open) report.close();
  inspect(id);
  detail.hidden = false;
  document.querySelector(".canvas").scrollIntoView({ block: "nearest" });
  $("node-" + id).scrollIntoView({ block: "nearest" });
}
function dismiss() {
  if (detail.contains(document.activeElement)) $("node-" + active).focus();
  detail.hidden = true;
}
$("dismiss").onclick = dismiss;
document.querySelector(".map").onclick = (event) => {
  if (!event.target.closest(".point")) dismiss();
};
document.addEventListener("keydown", (event) => {
  if (
    event.key === "Escape" &&
    !dialog.open &&
    !report.open &&
    !$("appearance").matches(":popover-open")
  )
    dismiss();
});
function finish() {
  dismiss();
  inspect(trail.at(-1));
  $("inspector").querySelector("code").append(" · Source unknown");
  if (!motion.matches)
    $("result").animate(
      { opacity: [0, 1] },
      { duration: 160, easing: "ease-out" },
    );
}
function play(mode) {
  dismiss();
  clearTimeout(timer);
  if (motion.matches) {
    finish();
    return;
  }
  const queue = steps(mode);
  visible = mode === "trace" ? ids.filter((id) => !trail.includes(id)) : [];
  $("skip").hidden = false;
  $("result").hidden = true;
  function next() {
    const id = queue.shift();
    if (id === "report" || motion.matches) {
      finish();
      return;
    }
    visible = [...visible, id];
    select(id, true);
    timer = setTimeout(next, 1300);
  }
  next();
}
$("replay").onclick = () => play("replay");
$("trace").onclick = () => play("trace");
$("skip").onclick = finish;
form.onsubmit = (e) => {
  e.preventDefault();
  const text = $("prompt").value.trim();
  if (!text) return;
  const note = { target: active, time: new Date().toLocaleTimeString(), text };
  try {
    const key = prefix + Date.now() + ":" + crypto.randomUUID();
    localStorage.setItem(key, JSON.stringify([note]));
  } catch {
    $("storage").textContent =
      "Couldn’t save your instruction. Try again before leaving.";
    $("prompt").focus();
    return;
  }
  notes.push(note);
  $("storage").textContent = savedMessage;
  $("prompt").value = "";
  drafts.delete(active);
  renderNotes();
  $("conversation").scrollTop = $("conversation").scrollHeight;
};
const dialog = $("reader");
function read() {
  const methodology = location.hash === "#methodology";
  if (methodology) report.close();
  $("methodology").hidden = !methodology;
  $("workbench").hidden = methodology;
  document.title = methodology ? "Methodology · Armillary" : "Armillary";
  if (methodology) window.scrollTo(0, 0);
  if (location.hash === "#bulletin/12-may/section-2") {
    if (!document.querySelector("#inspector a") || !$("skip").hidden)
      inspect("bulletin");
    detail.hidden = false;
    document.querySelector("#inspector a").focus({ preventScroll: true });
    dialog.showModal();
  } else dialog.close();
}
$("close").onclick = () => dialog.close();
dialog.onclose = () => {
  if (location.hash === "#bulletin/12-may/section-2")
    history.replaceState(null, "", location.pathname + location.search);
};
window.addEventListener("hashchange", read);
inspect("main");
read();
