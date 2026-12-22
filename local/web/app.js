import { graph } from "../../prototype/graph.js";
import horizon from "../../prototype/assets/horizon.svg";
import { mapEvents, visible, label, sourceLink, thread } from "./events.js";
const $ = (id) => document.getElementById(id);
$("symbol").innerHTML = horizon;
$("switch-theme").onclick = () => document.body.classList.toggle("antares");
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
function attachments() {
  $("uploads").replaceChildren(
    ...files.map((file, i) =>
      button(file.name + " ×", () => {
        files.splice(i, 1);
        attachments();
      }),
    ),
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
      budget: !sample && amount ? Number(amount) : undefined,
    });
    if (n !== revision) return;
    if (!sample) {
      files = files.filter((f) => !uploads.includes(f));
      attachments();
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
  canvas?.destroy();
  canvas = null;
  camera.held = false;
  selected = target = current = budget = undefined;
  expanded.clear();
  $("message").value = "";
  $("intent").value = "instruct";
  $("case").hidden = $("home").hidden = $("back").hidden = true;
  error("");
  try {
    if (!location.hash.startsWith("#case=")) {
      await home();
      return;
    }
    $("back").hidden = false;
    const snapshot =
      data ?? (await api(caseUrl(decodeURIComponent(location.hash.slice(6)))));
    if (n === revision) render(snapshot);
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
  if (data !== current) budget = data.budget;
  current = data;
  $("case").hidden = false;
  $("status").textContent =
    (data.provider === "airport"
      ? "Fictional airport"
      : data.provider === "openrouter"
        ? "OpenRouter"
        : "ChatGPT") +
    " · " +
    data.status;
  $("spent").textContent =
    money(data.cost ?? 0) +
    (budget != null ? " / " + money(budget) : "") +
    (data.provider === "chatgpt" ? " excluding plan usage" : "") +
    (data.uncertain ? " · charge unconfirmed" : "");
  error(data.error);
  const running = data.status === "running";
  $("run").hidden = !running && !resumable;
  $("run").textContent = running ? "Pause" : "Resume";
  $("change-budget").hidden = !resumable || data.provider === "airport";
  $("verdict").hidden = !data.events.some((e) => e.type === "report");
  $("compose").hidden = resumable;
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
  const map = document.querySelector(".map");
  const focus = document.activeElement.closest(".point")?.id;
  const prior = canvas?.snapshot();
  canvas?.destroy();
  canvas = null;
  if (!current.events.length) return;
  canvas = graph(
    map,
    select,
    () => select(null),
    mapEvents(current.events, expanded),
    prior,
    camera,
  );
  canvas.select(selected);
  if (focus) $(focus)?.focus({ preventScroll: true });
}
function select(id) {
  selected = id;
  if (id && !$("node-" + id)) {
    expanded.add(thread(current.events, id));
    draw();
  }
  canvas?.select(id);
  detail();
  if (id) $("detail-body").focus({ preventScroll: true });
}
function jump(event) {
  const link = button(event.title, () => select(event.id));
  link.className = "jump";
  return link;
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
  const log = $("notes");
  const pinned =
    !log.children.length ||
    log.scrollTop + log.clientHeight >= log.scrollHeight - 1;
  const items = current.events.filter(
    (e) =>
      activity ||
      visible(e) ||
      ["instruction", "stop", "note", "lead"].includes(e.type),
  );
  log.replaceChildren(
    ...items.map((e) => {
      const article = node("article", "");
      article.append(node("small", description(e)), jump(e));
      if (e.detail && e.detail !== e.title && e.type !== "source")
        article.append(node("p", e.detail));
      if (activity && e.query) article.append(node("code", e.query));
      return article;
    }),
  );
  if (pinned) log.scrollTop = log.scrollHeight;
}
function externalLink(title, url) {
  const link = node("a", title);
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}
function detail() {
  const e = byId(selected);
  $("notes").hidden = !!e;
  $("margin-head").hidden = !!e;
  $("detail-panel").hidden = !e;
  const pinned = byId($("message").value ? target : selected);
  $("target-row").hidden = !pinned;
  $("target").textContent = pinned ? "Reply to " + pinned.title : "";
  if (!e) return;
  const branch = thread(current.events, e.id);
  $("expand").textContent = expanded.has(branch)
    ? "Collapse branch"
    : "Expand branch";
  const body = $("detail-body");
  body.replaceChildren(node("small", description(e)), node("h3", e.title));
  if (e.query) body.append(node("code", e.query));
  if (e.quote) {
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
  if (e.locator) body.append(node("small", e.locator));
  if (e.detail && e.detail !== e.title && !e.results?.length)
    body.append(node("p", e.detail));
  for (const [title, url] of [
    ["Open publisher", sourceLink(e.url)],
    ["Open saved original", sourceLink(e.original, true)],
  ]) {
    if (!url) continue;
    body.append(externalLink(title, url));
  }
  if (!$("compose").hidden) {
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
  const related = new Set([e.parent, ...(e.links ?? [])]);
  const rows = current.events.filter(
    (child) =>
      child.id !== e.id &&
      (related.has(child.id) ||
        child.parent === e.id ||
        child.links?.includes(e.id)),
  );
  if (rows.length)
    body.append(node("small", "Connected items"), ...rows.map(jump));
}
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
$("close-detail").onclick = () => {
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
      target: target ?? undefined,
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
$("verdict").onclick = () =>
  select(current.events.findLast((e) => e.type === "report").id);
navigate();
