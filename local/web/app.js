import { graph } from "../../prototype/graph.js";
import {
  mapEvents,
  label,
  sourceLink,
  thread,
  connections,
  frontier,
  impact,
  evidenceLayers,
} from "./events.js";
import { report } from "../../prototype/workbench.js";
import { installDrawers } from "../../prototype/drawers.js";
import { nodePreview } from "../../prototype/preview.js";
import { renderLog, renderReport, reportText } from "./journal.js";
import { renderMedia } from "./media.js";
import { archive, openArchive, graphJSON } from "./portable.js";
const $ = (id) => document.getElementById(id);
const compact = matchMedia("(max-width: 959px)");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const drawers = installDrawers(chip, {}, []);
const preview = nodePreview($("detail"), (id) => inspect(byId(id)));
let cards = {},
  showLeads = false,
  imported,
  replaying,
  frame,
  timer,
  step = 0;
const node = (tag, text) => {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
};
function button(title, run) {
  const b = node("button", title);
  b.type = "button";
  b.onclick = run;
  return b;
}
const money = (n) =>
  Number(n).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 6,
  });
const caseUrl = (id) => "/api/cases/" + encodeURIComponent(id);
const caseHash = (id) => "#case=" + encodeURIComponent(id);
let current,
  connection,
  canvas,
  selected,
  target,
  budget,
  activity = false,
  files = [],
  revision = 0;
const expanded = new Set();
const byId = (id) => current.events.find((e) => e.id === id);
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
async function api(url, body, method = body ? "POST" : "GET") {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) throw Error(data?.error ?? response.statusText);
  return data;
}
async function operation(control, task) {
  if (control.disabled) return;
  error("");
  control.disabled = true;
  try {
    await task();
  } catch (e) {
    error(e.message);
  } finally {
    control.disabled = false;
  }
}
let thumbnails = [];
function attachments() {
  for (const url of thumbnails) URL.revokeObjectURL(url);
  thumbnails = [];
  $("uploads").replaceChildren(
    ...files.map((file, i) => {
      const remove = button(file.name + " ×", () => {
        files.splice(i, 1);
        attachments();
      });
      if (file.type.startsWith("image/")) {
        const image = node("img", "");
        image.alt = "";
        image.src = URL.createObjectURL(file);
        thumbnails.push(image.src);
        remove.prepend(image);
      }
      return remove;
    }),
  );
}
function attach(list) {
  files.push(...list);
  attachments();
}
$("attach").onclick = () => $("files").click();
$("files").onchange = (e) => {
  attach(e.target.files);
  e.target.value = "";
};
$("claim").onpaste = (e) => {
  if (e.clipboardData.files.length) attach(e.clipboardData.files);
};
function encode(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve({
        name: file.name,
        type: file.type,
        data: reader.result.split(",")[1],
      });
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
let submitting = false;
let caseTitles = new Map();
$("filter").oninput = () => {
  for (const row of $("cases").children)
    row.hidden = !row
      .querySelector("a")
      .textContent.toLowerCase()
      .includes($("filter").value.trim().toLowerCase());
};
async function home() {
  const n = revision;
  const { providers, cases, login } = await api("/api/config");
  if (n !== revision) return;
  caseTitles = new Map(cases.map((c) => [c.id, c.title]));
  const live = providers.filter((p) => p.id !== "airport");
  const select = $("provider");
  const previous = select.value;
  select.replaceChildren(...live.map((p) => new Option(p.label, p.id)));
  const update = () => {
    const p = live.find((p) => p.id === select.value);
    $("access").textContent = p?.reason ?? "";
    $("airport").disabled = submitting;
    $("begin").disabled = submitting || !p?.available;
    $("login").hidden = !(p?.id === "chatgpt" && login);
    if (login) $("login").href = login;
  };
  select.value =
    live.find((p) => p.id === previous)?.id ??
    live.find((p) => p.available)?.id ??
    live[0]?.id ??
    "";
  select.onchange = update;
  update();
  $("cases").replaceChildren(
    ...cases.map((c) => {
      const row = node("div", "");
      const link = node("a", c.title);
      link.href = caseHash(c.id);
      link.append(
        node(
          "small",
          c.status + " · " + new Date(c.updatedAt).toLocaleString(),
        ),
      );
      const remove = button("Delete", () => {
        if (confirm("Delete this local investigation?"))
          operation(remove, async () => {
            await api(caseUrl(c.id), undefined, "DELETE");
            await home();
          });
      });
      row.append(link, remove);
      return row;
    }),
  );
  $("filter").oninput();
  $("saved").hidden = !cases.length;
  $("home").hidden = false;
}
async function create(sample) {
  if (submitting || (!sample && $("begin").disabled)) return;
  const n = revision;
  const input = $("claim").value;
  const text = sample ? "" : input.trim();
  const provider = sample ? "airport" : $("provider").value;
  const amount = $("budget").value;
  const time = $("source-date").value,
    place = $("source-place").value.trim();
  const uploads = sample ? [] : [...files];
  if (!sample && !text && !uploads.length)
    return error("Enter a claim or attach a file.");
  submitting = true;
  $("provider").onchange();
  error("");
  try {
    const encoded = await Promise.all(uploads.map(encode));
    if (n !== revision) return;
    const data = await api("/api/cases", {
      provider,
      text,
      files: encoded,
      time: sample ? undefined : time || undefined,
      place: sample ? undefined : place || undefined,
      budget: !sample && amount ? Number(amount) : undefined,
    });
    if (n !== revision) return;
    if (!sample) {
      files = files.filter((f) => !uploads.includes(f));
      attachments();
      if ($("source-date").value === time) $("source-date").value = "";
      if ($("source-place").value.trim() === place)
        $("source-place").value = "";
      if ($("claim").value === input) $("claim").value = "";
    }
    history.pushState(null, "", caseHash(data.id));
    navigate(data);
  } catch (e) {
    if (n === revision) error(e.message);
  } finally {
    submitting = false;
    $("provider").onchange();
  }
}
$("submit-case").onsubmit = (e) => {
  e.preventDefault();
  create(false);
};
$("airport").onclick = () => create(true);
function disconnect() {
  connection?.close();
  connection = null;
}
async function navigate(data) {
  const n = ++revision;
  disconnect();
  stopTrace();
  replaying = null;
  pauseReplay();
  preview.clear();
  drawers.hideAll();
  report.close();
  $("relations").close();
  $("menu").hidePopover();
  $("detail").hidden = true;
  for (const id of ["save", "download", "copy-link", "case-status"])
    $(id).hidden = true;
  $("workbench").hidden = location.hash === "#methodology";
  $("methodology").hidden = !$("workbench").hidden;
  canvas?.destroy();
  canvas = null;
  camera.held = false;
  selected = target = current = budget = undefined;
  expanded.clear();
  $("message").value = "";
  $("intent").value = "instruct";
  $("example").hidden = $("home").hidden = $("back").hidden = true;
  error("");
  try {
    if ($("workbench").hidden) return;
    if (
      !location.hash.startsWith("#case=") &&
      !(location.hash === "#archive" && imported)
    ) {
      await home();
      return;
    }
    $("back").hidden = false;
    const snapshot =
      location.hash === "#archive"
        ? imported
        : (data ??
          (await api(caseUrl(decodeURIComponent(location.hash.slice(6))))));
    if (n === revision) {
      render(snapshot);
      if (!compact.matches) {
        $("notes-toggle").click();
        $("conversation").scrollTop = $("conversation").scrollHeight;
      }
    }
  } catch (e) {
    if (n === revision) error(e.message);
  }
}
$("back").onclick = () => (location.hash = "");
window.onhashchange = () => navigate();
window.addEventListener("pagehide", disconnect);
window.addEventListener("pageshow", (e) => {
  if (e.persisted) navigate();
});
function render(data) {
  const resumable = data.status === "paused" || data.status === "failed";
  if (data !== current && !replaying && current?.status !== "replaying")
    budget = data.budget;
  current = data;
  $("example").hidden = $("case-status").hidden = false;
  $("copy-link").hidden = !!data.readOnly;
  $("download").hidden = $("save").hidden = !!replaying;
  $("play").hidden = data.status === "running";
  $("end").hidden = !replaying;
  $("position").hidden = !replaying;
  $("status").textContent =
    (data.provider === "airport"
      ? "Fictional airport"
      : data.provider === "openrouter"
        ? "OpenRouter"
        : "ChatGPT") +
    " · " +
    (replaying
      ? "Replay " + (step + 1) + " / " + replaying.events.length
      : data.readOnly
        ? "Read-only archive"
        : data.status);
  $("spent").textContent =
    money(data.cost ?? 0) +
    (budget != null ? " / " + money(budget) : "") +
    (data.provider === "chatgpt" ? " excluding plan usage" : "") +
    (data.uncertain ? " · charge unconfirmed" : "");
  error(data.error);
  const running = data.status === "running";
  $("run").hidden = data.readOnly || (!running && !resumable);
  $("run").textContent = running ? "Pause" : "Resume";
  $("change-budget").hidden =
    data.readOnly || !resumable || data.provider === "airport";
  $("open-report").hidden = false;
  $("open-report").textContent = data.events.some(
    (e) => e.type === "report" && !["outdated", "stopped"].includes(e.status),
  )
    ? "Open report"
    : "Provisional report";
  $("compose").hidden = !!data.readOnly || resumable;
  $("report-title").textContent = data.title;
  renderReport($("report-content"), data, { chip });
  draw();
  notes();
  detail();
  if (!running) disconnect();
  else if (!connection) {
    const ticket = data.start ? "?start=" + encodeURIComponent(data.start) : "";
    const stream = (connection = new EventSource(
      caseUrl(data.id) + "/events" + ticket,
    ));
    stream.onmessage = (e) => {
      if (stream !== connection) return;
      const state = JSON.parse(e.data);
      if (state.revision >= current.revision) render(state);
    };
    stream.onerror = () => {
      if (stream !== connection) return;
      disconnect();
      error("Connection lost. Reload to check the saved investigation.");
    };
  }
}
function draw() {
  preview.clear();
  stopTrace();
  const focus = document.activeElement.closest(".point")?.id;
  const prior = canvas?.snapshot();
  canvas?.destroy();
  cards = mapEvents(current.events, expanded);
  drawers.index(cards);
  canvas = graph(
    document.querySelector(".map"),
    select,
    () => select(null),
    cards,
    prior,
    camera,
  );
  preview.bind(cards);
  canvas.select(selected);
  if (focus) $(focus)?.focus({ preventScroll: true });
  $("trace").hidden = !evidenceLayers(current.events, cards).length;
  updateFrontier();
}
function select(id) {
  preview.clear();
  stopTrace();
  selected = id;
  if (id && !cards[id]) {
    expanded.add(thread(current.events, id));
    draw();
  }
  canvas?.select(id);
  drawers.select(id);
  detail();
  if (id) $("inspector").focus({ preventScroll: true });
}
function chip(id) {
  const b = button(byId(id)?.title || "Unavailable", () => {
    if (!byId(id)) return;
    if (report.open) report.close();
    $("relations").close();
    drawers.reveal(id);
    select(id);
  });
  b.className = "chip";
  b.dataset.node = id;
  return b;
}
function jump(event) {
  return chip(event.id);
}
function description(e) {
  return [
    label(e),
    e.status,
    e.actor,
    e.relation,
    e.stance,
    e.at && new Date(e.at).toLocaleTimeString(),
    e.cost != null && money(e.cost),
  ]
    .filter(Boolean)
    .join(" · ");
}
function notes() {
  renderLog($("conversation"), current, {
    chip,
    activity,
    reply,
    pursue: (id, b) => send(b, { action: "pursue", target: id }),
  });
  drawers.select(selected);
}
function reply(id, correct = false, text = "") {
  if ($("compose").hidden) return;
  if (
    $("message").value &&
    (target !== id || (text && text !== $("message").value)) &&
    !confirm("Replace your current draft?")
  )
    return;
  if (target !== id) $("message").value = "";
  target = id;
  $("intent").value = correct ? "correct" : "instruct";
  if (text) $("message").value = text;
  if (compact.matches) select(null);
  if ($("notes").hidden) $("notes-toggle").click();
  syncTarget();
  $("message").focus();
}
function syncTarget() {
  const pinned = byId(target === undefined ? selected : target);
  $("target-row").hidden = !pinned;
  $("target").textContent = pinned ? "Reply to " + pinned.title : "";
}
function updateFrontier() {
  const groups = frontier(current.events);
  const count = current.events.filter(
    (e) => e.type === "lead" && e.status === "open",
  ).length;
  $("open-leads").textContent = "Leads (" + count + ")";
  $("open-leads").setAttribute("aria-pressed", showLeads);
  $("node-index").hidden = showLeads;
  for (const id of ["order-path", "order-type"])
    $(id).classList.toggle("alternate", showLeads);
  $("frontier").hidden = !showLeads;
  $("frontier").replaceChildren(
    ...groups.flatMap((g) => [node("h4", g.title), ...g.items.map(jump)]),
  );
  if (!groups.length) $("frontier").textContent = "No outstanding leads.";
}
$("open-leads").onclick = () => {
  showLeads = !showLeads;
  updateFrontier();
};
for (const id of ["order-type", "order-path"])
  $(id).addEventListener("click", () => {
    showLeads = false;
    updateFrontier();
  });
function externalLink(title, url) {
  const link = node("a", title);
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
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
function inspect(e) {
  const branch = thread(current.events, e.id);
  $("expand").textContent = expanded.has(branch)
    ? "Collapse branch"
    : "Expand branch";
  const body = $("inspector");
  body.tabIndex = -1;
  const title = node("h3", e.title);
  title.id = "detail-title";
  body.replaceChildren(node("small", description(e)), title);
  $("detail").hidden = false;
  const media = renderMedia(
    body,
    e,
    $("compose").hidden ? undefined : (text) => reply(e.id, true, text),
  );
  if (e.time || e.place)
    body.append(node("small", [e.time, e.place].filter(Boolean).join(" · ")));
  if (e.query) body.append(node("code", e.query));
  if (!media && e.quote) {
    const context = byId(e.parent)?.detail;
    const index = context?.indexOf(e.quote) ?? -1;
    if (index < 0) body.append(node("blockquote", e.quote));
    else {
      const passage = node("p", context.slice(0, index));
      passage.append(
        node("mark", e.quote),
        context.slice(index + e.quote.length),
      );
      body.append(passage);
    }
  }
  for (const result of e.results ?? []) {
    const url = sourceLink(result.url);
    if (url) body.append(externalLink(result.title || url, url));
    else body.append(node("strong", result.title || result.url));
    if (result.text) body.append(node("p", result.text));
  }
  for (const id of e.cases ?? []) {
    const link = node("a", caseTitles.get(id) ?? "Earlier case " + id);
    link.href = caseHash(id);
    body.append(link);
  }
  if (e.locator && !media) body.append(node("small", e.locator));
  if (!media && e.detail && e.detail !== e.title && !e.results?.length)
    body.append(node("p", e.detail));
  for (const [title, url] of [
    ["Open publisher", sourceLink(e.url)],
    ["Open saved original", sourceLink(e.original, true)],
  ]) {
    if (!url) continue;
    body.append(externalLink(title, url));
  }
  if (!$("compose").hidden) {
    body.append(
      button("Reply", () => reply(e.id)),
      button("Correct", () => reply(e.id, true)),
    );
    const action = (title, kind) => {
      const b = button(title, () => send(b, { action: kind, target: e.id }));
      body.append(b);
    };
    if (e.type === "lead" && e.status === "open")
      action("Pursue lead", "pursue");
    if (
      e.type === "question" &&
      current.status === "running" &&
      e.status !== "stopped"
    )
      action("Stop this thread", "stop");
  }
  const affected = impact(current.events, e.id);
  if (affected.length)
    body.append(node("small", "Affected conclusions"), ...affected.map(chip));
  const linked = connections(current.events, e.id);
  $("connections").hidden = !linked.length;
  for (const item of linked.filter(
    (item) => item.label === "Evidence" || item.label === "Used in",
  ))
    body.append(node("small", item.label), chip(item.id));
}
$("connections").onclick = () => {
  $("relations-title").textContent = byId(selected).title;
  $("relationships").replaceChildren(
    ...connections(current.events, selected).flatMap((r) => [
      node("small", r.label),
      chip(r.id),
    ]),
  );
  $("relations").showModal();
};
$("close-relations").onclick = () => $("relations").close();
$("expand").onclick = () => {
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
$("dismiss").onclick = () => {
  const id = selected;
  select(null);
  $("node-" + id)?.focus({ preventScroll: true });
};
$("clear").onclick = () => {
  target = $("message").value ? null : undefined;
  select(null);
};
$("message").oninput = () => {
  if (!$("message").value) {
    target = undefined;
    detail();
  } else if (target === undefined) target = selected ?? null;
};
function send(control, payload) {
  if (current.readOnly) return;
  const n = revision;
  return operation(control, async () => {
    const response = await api(caseUrl(current.id), payload);
    if (n !== revision) return;
    if (payload.text && $("message").value.trim() === payload.text) {
      $("message").value = "";
      target = undefined;
      $("intent").value = "instruct";
    }
    if (response.revision >= current.revision) render(response);
  });
}
$("compose").onsubmit = (e) => {
  e.preventDefault();
  const text = $("message").value.trim();
  if (text)
    send($("send"), {
      action: $("intent").value,
      text,
      target: (target === undefined ? selected : target) ?? undefined,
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
  $("amount").value = budget ?? "";
  $("budget-sheet").showModal();
};
$("budget-sheet").onclose = () => {
  if ($("budget-sheet").returnValue === "apply") {
    budget = $("amount").value ? Number($("amount").value) : null;
    render(current);
  }
  $("budget-sheet").returnValue = "";
};

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || document.querySelector(":modal,:popover-open"))
    return;
  if (!drawers.escape($("detail").hidden) && selected) $("dismiss").click();
});
document.querySelector(".method-link").onclick = () => {
  document.querySelector("#methodology > a").hash = location.hash || "#start";
};
$("copy-report").onclick = async () => {
  try {
    await navigator.clipboard.writeText(reportText(current));
    $("copy-status").textContent = "Copied";
  } catch {
    $("copy-status").textContent =
      "Copy failed. Select the report text to copy it manually.";
  }
};
$("open-file").onclick = $("open-json").onclick = () => {
  $("menu").hidePopover();
  $("archive").click();
};
$("archive").onchange = async () => {
  const file = $("archive").files[0];
  $("archive").value = "";
  if (!file) return;
  try {
    const value = openArchive(await file.text());
    imported = value;
    history.pushState(null, "", "#archive");
    navigate();
  } catch {
    error("Choose a saved Armillary case JSON file.");
  }
};
function download(contents, name, type) {
  const link = node("a", "");
  link.href = URL.createObjectURL(new Blob([contents], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href));
}
$("save").onclick = () => {
  $("menu").hidePopover();
  download(archive(current), "case.json", "application/json");
};
$("download").onclick = (event) => {
  event.preventDefault();
  $("menu").hidePopover();
  download(graphJSON(current), "graph.jsonld", "application/ld+json");
};
$("copy-link").onclick = async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    $("copy-link").textContent = "Copied · opens on this device";
  } catch {
    error("Copy this local address from your browser.");
  }
};
$("menu").addEventListener("toggle", () => {
  $("copy-link").textContent = "Copy local case link";
});
function stopTrace() {
  cancelAnimationFrame(frame);
  $("skip").hidden = true;
  if (current)
    $("trace").hidden = !evidenceLayers(current.events, cards).length;
  canvas?.fill([]);
}
function finishTrace() {
  stopTrace();
  canvas.fill(evidenceLayers(current.events, cards).flat());
}
$("trace").onclick = () => {
  select(null);
  canvas.recenter();
  if (motion.matches) return finishTrace();
  const layers = evidenceLayers(current.events, cards);
  const start = performance.now();
  $("skip").hidden = false;
  $("trace").hidden = true;
  function tick(now) {
    const position = Math.max(0, now - start) / 850;
    const i = Math.floor(position);
    if (i >= layers.length) return finishTrace();
    canvas.fill(layers.slice(0, i).flat(), layers[i], position - i);
    frame = requestAnimationFrame(tick);
  }
  tick(start);
};
$("skip").onclick = finishTrace;
motion.addEventListener("change", () => {
  if (motion.matches && !$("skip").hidden) finishTrace();
});
function pauseReplay() {
  clearInterval(timer);
  timer = null;
  $("play").textContent = replaying ? "Play" : "Replay";
}
function showStep(i) {
  selected = undefined;
  step = i;
  $("position").value = i;
  render({
    ...replaying,
    readOnly: true,
    status: "replaying",
    events: replaying.events.slice(0, step + 1),
  });
  if (step === replaying.events.length - 1) pauseReplay();
}
$("position").oninput = () => {
  pauseReplay();
  showStep(Number($("position").value));
};
$("play").onclick = () => {
  if (timer) return pauseReplay();
  if (!replaying || step === replaying.events.length - 1) {
    replaying = current.readOnly && replaying ? replaying : current;
    $("position").max = replaying.events.length - 1;
    showStep(0);
  }
  if (step < replaying.events.length - 1) {
    $("play").textContent = "Pause replay";
    timer = setInterval(() => showStep(step + 1), 850);
  }
};
$("end").onclick = () => {
  const original = replaying;
  replaying = null;
  pauseReplay();
  render(original);
};
navigate();
