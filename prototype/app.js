import { graph } from "./graph.js";
import { records, steps, loadNotes, trace } from "./session.js";
import original from "./assets/original.svg";
import horizon from "./assets/horizon.svg";
const $ = (id) => document.getElementById(id);
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const key = "armillary-airport-instructions";
let notes = [];
try {
  notes = loadNotes(localStorage.getItem(key));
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
const paint = graph(document.querySelector(".map"), inspect);
let timer,
  active = "claim",
  visible = ids;
const drafts = new Map();
const form = document.querySelector("form");
function chip(id) {
  const el = document.createElement("button");
  el.className = "chip";
  el.textContent = records[id].label;
  el.onclick = () => {
    inspect(id);
    $("inspector").scrollIntoView({ block: "nearest" });
  };
  return el;
}
for (const id of ["bulletin", "archive"]) $("verification").append(chip(id));
for (const id of trail) $("trail").append(chip(id));

function renderNotes() {
  const box = $("conversation");
  const position = box.scrollTop;
  box.replaceChildren();
  function entry(id, text, time) {
    const line = document.createElement("div");
    line.className = "entry" + (id === active ? " selected" : "");
    line.append(
      chip(id),
      document.createTextNode((time ? time + " · " : "") + text),
    );
    box.append(line);
  }
  for (const id of visible) entry(id, records[id].note);
  for (const n of notes)
    if (visible.includes(n.target)) entry(n.target, n.text, n.time);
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
  $("report").hidden = false;
  select(id);
}
function finish() {
  inspect(trail.at(-1));
  $("inspector").querySelector("code").append(" · Source unknown");
  if (!motion.matches)
    $("report").animate(
      [
        { opacity: 0, transform: "translateY(8px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 330 },
    );
}
function play(mode) {
  clearTimeout(timer);
  if (motion.matches) {
    finish();
    return;
  }
  const queue = steps(mode);
  visible = mode === "trace" ? ids.filter((id) => !trail.includes(id)) : [];
  $("skip").hidden = false;
  $("report").hidden = true;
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
$("prompt").onfocus = () => {
  if (!$("skip").hidden) inspect(active);
};
form.onsubmit = (e) => {
  e.preventDefault();
  const text = $("prompt").value.trim();
  if (!text) return;
  notes.push({ target: active, time: new Date().toLocaleTimeString(), text });
  try {
    localStorage.setItem(key, JSON.stringify(notes));
  } catch {
    $("storage").textContent = "Simulation";
  }
  $("prompt").value = "";
  drafts.delete(active);
  renderNotes();
  $("conversation").scrollTop = $("conversation").scrollHeight;
};
const dialog = document.querySelector("dialog");
function read() {
  if (location.hash === "#bulletin/12-may/section-2") {
    inspect("bulletin");
    dialog.showModal();
  } else dialog.close();
}
$("close").onclick = () => dialog.close();
dialog.onclose = () =>
  history.replaceState(null, "", location.pathname + location.search);
window.addEventListener("hashchange", read);
inspect("claim");
read();
