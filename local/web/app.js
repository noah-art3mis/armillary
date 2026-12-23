import { pinnedCards } from "./pinned.js";
import { bindLayout } from "./layout.js";
import { evidenceCards, knowledgeDialog, qualifiers } from "./projections.js";
import { partition } from "../history.js";
import { hostedControls, appendReference } from "./hosted.js";
import { bindLabels, english, languageFor, translate } from "./language.js";
import { annotateAnswer } from "./answer-links.js";
import { displayTime, parseTime } from "./time.js";
import { thumbnail } from "./thumbnail.js";
import { highlightedPassage } from "./excerpt.js";
import { costPopover, costSummary, showTooltip } from "./costs.js";
import { markdownBody, reportBody } from "./report-markdown.js";
import { installChoices } from "./models.js";
import { pulse } from "./pulse.js";
import { graph } from "../../prototype/graph.js";
import {
  replayStops,
  mapEvents,
  eventTitle,
  extractedLink,
  number,
  references,
  label,
  sourceLink,
  thread,
  connections,
  impact,
} from "./events.js";
import "../../prototype/chrome.js";
import { reportDialog, investigationSheet } from "./panels.jsx";
import { installDrawers } from "../../prototype/drawers.js";

import {
  outcome,
  reportDetail,
  installLog,
  renderReport,
  reportText,
} from "./journal.js";
import { renderMedia } from "./media.js";
import { archive, openArchive, graphJSON } from "./portable.js";
import { renderTokens } from "./tokens.js";
import { icon, nodeTypes } from "./icons.js";
const $ = (id) => document.getElementById(id);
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

let cards = {},
  imported,
  replaying,
  stops = [],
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
  b.className = "control compact";
  b.onclick = run;
  return b;
}
const money = (n) =>
  Number(n).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 6,
  });
const costs = costPopover($("spent"), $("cost-details"));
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
let allBranches = false;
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
let sessionMarker;
async function api(url, body, method = body ? "POST" : "GET") {
  const response = await fetch(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(sessionMarker ? { "X-Armillary-Session": sessionMarker } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 403 && sessionMarker) {
    location.replace("/");
    throw Error("Access denied.");
  }
  if (url === "/api/config")
    sessionMarker = response.headers.get("X-Armillary-Session");
  if (response.ok && url === "/api/cases/export") return response.blob();
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok)
    throw Object.assign(Error(t(data?.error ?? response.statusText)), {
      reason: data?.error,
      status: response.status,
    });
  return data;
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
let draftBudget;
for (const [id, type] of [
  ["begin", "instruction"],
  ["open-investigation", "search"],
  ["open-evidence", "evidence"],
  ["view-knowledge", "knowledge"],
  ["context-toggle", "time"],
  ["pick-time", "calendar"],
  ["attach", "attach"],
  ["budget", "budget"],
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
  ["use-keys", "settings"],
  ["advanced-label", "advanced"],
  ["download", "download"],
  ["open-json", "open"],
  ["copy-link", "connect"],
  ["copy-report", "copy"],
])
  $(id).insertAdjacentHTML("afterbegin", icon(type));
let submitting = false;
let caseTitles = new Map(),
  numbers = new Map();
for (const field of document.querySelectorAll(
  "#home button:not(.text-action),#home input:not([type=file]),#home select,#budget-sheet input,#budget-sheet button,#report .report-actions button",
))
  field.classList.add("control");
for (const control of document.querySelectorAll(
  ".toolbar button,#compose button,#activity,#connections,#expand",
))
  control.classList.add("control", "compact");
const timeInput = $("source-date"),
  picker = $("date-picker");
$("pick-time").onclick = () => {
  picker.value = parseTime(timeInput.value) ?? "";
  if (picker.showPicker) picker.showPicker();
  else picker.click();
};
picker.oninput = () => {
  timeInput.value = displayTime(picker.value);
};
timeInput.onchange = () => {
  const time = parseTime(timeInput.value);
  if (time) timeInput.value = displayTime(time);
};
$("context-toggle").onclick = () => {
  $("context").hidden = !$("context").hidden;
  $("context-toggle").setAttribute("aria-expanded", !$("context").hidden);
};
const header = document.querySelector("#workbench header");
const brand = header.querySelector("h1");
brand.append(document.querySelector(".beta-label"));
document
  .querySelector("#home-footer nav")
  .prepend(header.querySelector(".byline"));
$("new-case").hidden = false;
const newInvestigation = $("new-case").cloneNode(true);
newInvestigation.id = "menu-new-case";
newInvestigation.onclick = () => $("menu").hidePopover();
$("new-case").before(newInvestigation);
$("backup").before($("new-case"));
$("new-case").classList.add("control", "primary");
$("case-title").before($("open-report"));
$("open-report").classList.add("control", "compact", "primary", "report-link");
$("new-case").onclick = $("close-saved").onclick = () => $("saved").close();
$("saved").onclick = (e) => {
  if (
    e.target === $("saved") &&
    e.clientX < $("saved").getBoundingClientRect().left
  )
    $("saved").close();
};
$("home-library").prepend($("library").querySelector("svg").cloneNode(true));
$("library").onclick = $("home-library").onclick = async () => {
  try {
    await home();
  } catch (e) {
    error(e.message);
    return;
  }
  $("saved").showModal();
};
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
const deletion = $("delete-case");
function confirmDeletion(trigger, id) {
  const confirm = $("confirm-delete");
  confirm.onclick = () =>
    operation(confirm, async () => {
      deletion.hidePopover();
      await api(caseUrl(id), undefined, "DELETE");
      if (current?.id === id) location.hash = "";
      else await home();
    });
  deletion.onbeforetoggle = (event) =>
    trigger.setAttribute("aria-expanded", event.newState === "open");
  deletion.showPopover({ source: trigger });
  const box = trigger.getBoundingClientRect();
  const gap = parseFloat(
    getComputedStyle(deletion).getPropertyValue("--space-2"),
  );
  deletion.style.left = Math.max(gap, box.right - deletion.offsetWidth) + "px";
  const above = box.top - gap - deletion.offsetHeight;
  deletion.style.top =
    (box.bottom + gap + deletion.offsetHeight <= innerHeight
      ? box.bottom + gap
      : Math.max(gap, above)) + "px";
}
$("saved").addEventListener("scroll", () => deletion.hidePopover());
window.addEventListener("resize", () => deletion.hidePopover());
function providerSettings(provider) {
  $("access").textContent = t(provider?.reason) ?? "";
}
async function home() {
  const n = revision;
  const { providers, cases, searchProviders, hosted } =
    await api("/api/config");
  if (n !== revision) return;
  account.update(hosted);
  caseTitles = new Map(cases.map((c) => [c.id, c.title]));
  const live = providers.filter((p) => p.id !== "airport");
  const select = $("provider");
  installChoices(account.models(live), searchProviders, t);
  const update = () => {
    const p = live.find((p) => p.id === select.value);
    providerSettings(p);
    $("begin").disabled = submitting;
    $("begin").dataset.available = String(!!p?.available);
    return p;
  };
  select.onchange = () => {
    const provider = update();
    if (provider && !provider.available) $("settings").showModal();
  };
  update();
  $("cases").replaceChildren(
    ...cases.map((c) => {
      const row = node("div", "");
      const link = node("a");
      const title = node("span", c.title);
      link.append(thumbnail(c.graph), title);
      link.href = caseHash(c.id);
      link.onclick = () => $("saved").close();
      const timestamp = node(
        "small",
        t(c.status) +
          " · " +
          new Date(c.updatedAt).toLocaleString(
            document.documentElement.lang === "en"
              ? "en-GB"
              : document.documentElement.lang,
            {
              dateStyle: "short",
              timeStyle: "short",
              hourCycle: "h23",
            },
          ),
      );
      const remove = button("", () => confirmDeletion(remove, c.id));
      remove.classList.add("delete-case");
      remove.setAttribute("aria-label", t("Delete investigation"));
      remove.setAttribute("aria-expanded", "false");
      remove.setAttribute("aria-controls", deletion.id);
      remove.innerHTML = icon("delete");
      row.append(link, timestamp, remove);
      return row;
    }),
  );
  $("empty").hidden = cases.length > 0;
  $("backup").hidden = !hosted || !cases.length;
  $("guest-history").hidden = !!hosted?.email;
  $("export-error").textContent = "";
  $("home").hidden = !!current;
}
async function create() {
  if (submitting || $("begin").disabled) return;
  const n = revision;
  const input = $("claim").value;
  const text = input.trim();
  const provider = $("provider").value;
  const modelId = $("provider").dataset.modelId;
  const searchProvider = $("search-provider").value;
  const amount = draftBudget;
  const draftTime = timeInput.value;
  const time = parseTime(draftTime),
    place = $("source-place").value.trim();
  if (draftTime.trim() && !time) {
    if ($("context").hidden) $("context-toggle").click();
    timeInput.focus();
    return error(t("Enter a valid local date and time (DD/MM/YYYY HH:mm)."));
  }
  const endPublishedDate =
    (!$("sample-id").hidden && $("sample-id").dataset.cutoff) ||
    (time ? new Date(time).toISOString() : undefined);
  const uploads = [...files];
  if (!text && !uploads.length)
    return error(t("Enter a claim or attach a file."));
  submitting = true;
  $("begin").disabled = true;
  error("");
  try {
    const encoded = await Promise.all(uploads.map(encode));
    if (n !== revision) return;
    const data = await api("/api/cases", {
      provider,
      modelId,
      searchProvider,
      text,
      files: encoded,
      funding: account.funding(),
      sampleId:
        account.enabled && !$("sample-id").hidden
          ? $("sample-id").dataset.id
          : undefined,
      endPublishedDate,
      time:
        time ||
        (!$("sample-id").hidden && $("sample-id").dataset.date) ||
        undefined,
      place: place || undefined,
      budget: amount,
    });
    if (n !== revision) return;
    files = files.filter((f) => !uploads.includes(f));
    attachments();
    if (timeInput.value === draftTime) timeInput.value = "";
    if ($("source-place").value.trim() === place) $("source-place").value = "";
    if ($("claim").value === input) {
      $("claim").value = "";
      $("sample-id").hidden = true;
    }
    history.pushState(null, "", caseHash(data.id));
    navigate(data);
  } catch (e) {
    if (
      n === revision &&
      account.enabled &&
      (e.reason === "Guest limit reached." || e.status === 507)
    )
      await home().catch(() => {});
    if (n === revision) error(e.message);
  } finally {
    submitting = false;
    $("begin").disabled = false;
  }
}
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
$("submit-case").onsubmit = (e) => {
  e.preventDefault();
  if ($("begin").dataset.available === "false") $("settings").showModal();
  else create();
};
$("claim").oninput = () => ($("sample-id").hidden = true);

const comparisonColumns = [
  ["speaker", "Speaker"],
  ["reportingSource", "Reporting source"],
  ["location", "Location"],
  ["types", "Claim type"],
  ["strategies", "Checking strategy"],
  ["answerTypes", "Answer types"],
  ["formats", "Source formats"],
  ["reannotation", "Required reannotation"],
];
const benchmark = $("benchmark");
const datasets = [
  {
    id: "averitec",
    name: "AVeriTeC",
    columns: comparisonColumns,
    url: "https://fever.ai/dataset/averitec.html",
    description:
      "Claims with questions, answers and web sources explaining each verdict (dev set only).",
  },
  {
    id: "druid",
    name: "DRUID",
    columns: [
      ["claimant", "Claimant or subject"],
      ["passages", "Passages"],
      ["sources", "Sources"],
      ["earliest", "Earliest evidence"],
      ["latest", "Latest evidence"],
    ],
    url: "https://huggingface.co/datasets/copenlu/druid",
    description:
      "Evidence passages annotated for relevance and whether they support or contradict a claim (single split).",
  },
  {
    id: "multifc-dev",
    name: "MultiFC",
    columns: [
      ["linkHost", "Link host"],
      ["speaker", "Speaker"],
      ["checker", "Fact-checker"],
      ["categories", "Categories"],
      ["published", "Fact-check date"],
    ],
    url: "https://huggingface.co/datasets/pszemraj/multi_fc",
    description:
      "Claims from multiple fact-checking publishers, each with its own rating system (dev set only).",
  },
];
let selectedDataset = datasets[0];
const datasetTabs = datasets.map((dataset, index) => {
  const tab = node("button", dataset.name);
  tab.id = "tab-" + dataset.id;
  tab.className = "dataset-tab";
  tab.setAttribute("role", "tab");
  tab.setAttribute("aria-controls", "benchmark-panel");
  tab.onclick = () => {
    if (dataset === selectedDataset) return;
    selectedDataset = dataset;
    loadCases();
  };
  tab.onkeydown = (event) => {
    const last = datasetTabs.length - 1;
    const next = {
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowRight: index === last ? 0 : index + 1,
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    datasetTabs[next].focus();
    datasetTabs[next].click();
  };
  $("benchmark-tabs").append(tab);
  return tab;
});
const resizeCases = new ResizeObserver(() => {
  if (benchmark.open) $("benchmark-list").onscroll?.();
});
benchmark.onclose = () => resizeCases.disconnect();
$("close-benchmark").onclick = () => benchmark.close();
$("hosted-sample").onclick = () => {
  $("menu").hidePopover();
  if (submitting) return;
  const owner = revision;
  operation($("hosted-sample"), async () => {
    const item = await api("/api/averitec");
    if (owner === revision) await openSample(item);
  });
};
$("browse-averitec").onclick = () => {
  $("menu").hidePopover();
  if (submitting) return;
  benchmark.showModal();
  loadCases();
};
async function loadCases() {
  const { id: dataset, description, url, columns } = selectedDataset;
  datasetTabs.forEach((tab, index) => {
    const selected = datasets[index] === selectedDataset;
    tab.tabIndex = selected ? 0 : -1;
    tab.setAttribute("aria-selected", String(selected));
    if (selected) $("benchmark-panel").setAttribute("aria-labelledby", tab.id);
  });
  $("benchmark-description").querySelector("span").textContent = t(description);
  $("benchmark-description").querySelector("a").href = url;

  const list = $("benchmark-list"),
    search = $("benchmark-search"),
    shuffle = $("benchmark-shuffle"),
    count = $("benchmark-count");
  const table = node("table"),
    header = table.createTHead(),
    titles = header.insertRow();
  table.dataset.benchmark = dataset;
  table.setAttribute("aria-labelledby", "tab-" + dataset);
  for (const title of [
    "Claim",
    ...columns.map(([, label]) => label),
    "Options",
  ]) {
    const th = node("th", t(title));
    th.scope = "col";
    titles.append(th);
  }
  list.replaceChildren(table);
  search.value = "";
  search.oninput = shuffle.onclick = null;
  shuffle.disabled = true;
  count.textContent = t("Loading…");
  list.onscroll = null;
  resizeCases.disconnect();
  const active = () => benchmark.open && search.oninput === filter;
  let cases;
  const rows = new Map();
  function filter() {
    hideTip();
    const query = search.value.trim().toLowerCase();
    const matches = [];
    cases.forEach((item, index) => {
      if ((item.id + " " + item.claim).toLowerCase().includes(query))
        matches.push(index);
    });
    count.textContent = matches.length
      ? matches.length + " / " + cases.length
      : t("No matching cases");
    shuffle.disabled = matches.length < 2;
    shuffle.onclick = () => {
      // Shuffle only matching positions, always leading with a different case.
      for (let i = 0; i < matches.length - 1; i++) {
        const start = i === 0 ? 1 : i;
        const j = start + Math.floor(Math.random() * (matches.length - start));
        const a = matches[i],
          b = matches[j];
        [cases[a], cases[b]] = [cases[b], cases[a]];
      }
      filter();
    };
    table.replaceChildren(header);
    table.hidden = !matches.length;
    list.scrollTop = 0;
    let index = 0;
    function fill() {
      while (
        index < matches.length &&
        list.scrollHeight <= list.scrollTop + list.clientHeight + 1
      ) {
        const item = cases[matches[index++]];
        if (!rows.has(item)) rows.set(item, caseRow(item, dataset, columns));
        table.append(rows.get(item));
      }
    }
    list.onscroll = fill;
    resizeCases.observe(list);
    resizeCases.observe(table);
    fill();
  }
  search.oninput = filter;
  search.disabled = true;
  try {
    cases = await api("/api/" + dataset);
    if (!active()) return;
    search.disabled = false;

    filter();
  } catch (e) {
    if (!active()) return;
    list.textContent = t(e.message);
    count.textContent = "";
  }
}

const referenceDialog = $("benchmark-reference");
$("dismiss-reference").onclick = $("close-reference").onclick = () =>
  referenceDialog.close();
async function openReference(item, dataset) {
  const content = node("div");
  $("reference-body").replaceChildren(content);
  $("reference-claim").textContent = item.claim;
  $("reference-id").textContent = [item.id, item.date]
    .filter(Boolean)
    .join(" · ");
  content.textContent = t("Loading…");
  referenceDialog.showModal();
  referenceDialog.querySelector(".report-sheet").scrollTop = 0;
  try {
    const id = encodeURIComponent(item.id.slice(dataset.length + 1));
    const data = await api("/api/" + dataset + "/" + id);
    if (data.claim !== item.claim) throw Error();
    renderReference(content, data);
  } catch {
    content.textContent = t(
      dataset === "averitec"
        ? "Reference unavailable. Save the full development set as ~/.armillary/averitec-reference.json."
        : "Dataset unavailable",
    );
  }
}

const tip = $("benchmark-tip");
function hideTip() {
  tip.hidePopover();
}
$("benchmark-list").addEventListener("scroll", hideTip);
window.addEventListener("resize", hideTip);
benchmark.addEventListener("close", hideTip);
referenceDialog.addEventListener("close", hideTip);
benchmark.addEventListener("cancel", (event) => {
  if (tip.matches(":popover-open")) {
    event.preventDefault();
    hideTip();
  }
});
function option(label, description, glyph, action) {
  const title = t(label);
  const control = button("", () => {
    hideTip();
    action();
  });
  control.setAttribute("aria-label", title);
  control.innerHTML = icon(glyph);
  control.append(node("span", title));
  function show() {
    tip.replaceChildren(node("strong", title), node("div", t(description)));
    showTooltip(control, tip);
  }
  control.onpointerenter = (e) => {
    if (e.pointerType !== "touch") show();
  };
  control.onpointerleave = control.onblur = hideTip;
  control.onfocus = show;
  control.setAttribute("aria-description", t(description));
  return control;
}

function caseRow(item, dataset, columns) {
  const group = node("tbody"),
    row = group.insertRow(),
    claim = row.insertCell();
  claim.append(
    node(
      "small",
      [item.id, item.date || t("No date cutoff")].filter(Boolean).join(" · "),
    ),
    node("p", item.claim),
  );
  for (const [key, label] of columns) {
    const td = row.insertCell(),
      value = item.metadata?.[key];
    td.dataset.label = t(label);
    if (
      key === "categories" &&
      value?.startsWith("['") &&
      value.endsWith("']")
    ) {
      td.textContent = value.slice(2, -2).split("', '").join(", ");
    } else if (Array.isArray(value) && value.length) {
      for (const text of value) td.append(node("div", text));
    } else
      td.textContent =
        typeof value === "boolean"
          ? t(value ? "Yes" : "No")
          : value === "" || value == null || Array.isArray(value)
            ? "–"
            : value;
  }
  const options = row.insertCell();
  options.className = "case-options";
  const use = option(
    "Use as example",
    "Load this example without starting an investigation.",
    "correction",
    () => openSample(item),
  );
  const full = option(
    "Full reference",
    "View the original verdict and supporting material.",
    "report",
    () => openReference(item, dataset),
  );
  full.setAttribute("aria-haspopup", "dialog");
  options.append(use, full);
  row.onclick = (event) => {
    if (event.target.closest("button")) return;
    const selection = window.getSelection();
    if (
      selection &&
      !selection.isCollapsed &&
      selection.containsNode(row, true)
    )
      return;
    full.focus({ preventScroll: true });
    full.click();
  };
  return group;
}

function renderReference(root, data) {
  function link(label, value) {
    const href = sourceLink(value);
    if (!href) return;
    root.append(externalLink(t(label), href));
  }
  root.replaceChildren(node("strong", data.label ?? t("No reference verdict")));
  for (const e of data.evidence ?? []) {
    root.append(
      node(
        "h4",
        [
          e.id,
          t(e.relevant ? "Relevant" : "Irrelevant"),
          e.stance,
          e.gold ? t("Fact-check") : "",
          e.date,
        ]
          .filter(Boolean)
          .join(" · "),
      ),
      node("p", e.text),
    );
    link("Source", e.url);
  }
  if (data.justification) root.append(node("p", data.justification));
  link("Original claim", data.original_claim_url);
  link("Archive", data.cached_original_claim_url);
  link("Fact-check", data.fact_checking_article);
  for (const q of data.questions ?? []) {
    root.append(node("h4", q.question));
    for (const answer of q.answers ?? []) {
      root.append(
        node(
          "p",
          [answer.answer, answer.boolean_explanation].filter(Boolean).join(" "),
        ),
      );
      const metadata = [answer.answer_type, answer.source_medium].filter(
        Boolean,
      );
      if (metadata.length) root.append(node("small", metadata.join(" · ")));
      link("Source", answer.source_url);
      link("Archive", answer.cached_source_url);
    }
  }
}

async function openSample(item) {
  if (submitting) return;
  if (
    message.value &&
    !confirm(t("Discard your unsent message and open this claim?"))
  )
    return;
  const claim = $("claim"),
    time = $("source-date"),
    place = $("source-place");
  if (
    ((claim.value && $("sample-id").hidden) ||
      files.length ||
      time.value ||
      place.value) &&
    !confirm(
      t("Replace the current claim, files, time and place with this example?"),
    )
  )
    return;
  benchmark.close();
  files = [];
  attachments();
  time.value = place.value = "";
  claim.value = item.claim;
  $("sample-id").dataset.id = item.id;
  $("sample-id").dataset.date = item.date ?? "";
  $("sample-id").dataset.cutoff = item.endPublishedDate ?? "";
  $("sample-id").textContent =
    item.id +
    (item.endPublishedDate
      ? " · Exa · " +
        t("Published before") +
        " " +
        displayTime(item.endPublishedDate)
      : " · " + t("No date cutoff"));
  $("sample-id").hidden = false;
  if ($("home").hidden) {
    history.pushState(null, "", "#start");
    await navigate();
  }
  if (!$("home").hidden) claim.focus();
}

$("settings-toggle").onclick = async () => {
  $("menu").hidePopover();
  if (current) {
    const owner = revision;
    try {
      const { providers, hosted } = await api("/api/config");
      if (owner !== revision) return;
      account.update(hosted);
      providerSettings(providers.find((p) => p.id === current.provider));
    } catch (e) {
      error(e.message);
      return;
    }
  }
  $("settings").showModal();
};
$("open-privacy").onclick = () => $("privacy").showModal();
$("close-privacy").onclick = () => $("privacy").close();
$("close-settings").onclick = () => $("settings").close();
function disconnect() {
  connection?.close();
  connection = null;
}
async function navigate(data) {
  const n = ++revision;
  referenceDialog.close();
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
  $("token-page").hidden = account.enabled || location.hash !== "#tokens";
  if (!$("token-page").hidden) {
    disconnect();
    pauseReplay();
    $("menu").hidePopover();
    $("workbench").hidden = false;
    $("methodology").hidden = true;
    tokens();
    $("workbench").inert = true;
    window.scrollTo(0, 0);
    return;
  }
  $("tokens").replaceChildren();
  $("workbench").inert = false;
  disconnect();
  replaying = null;
  pauseReplay();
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
    "graph-layout",
  ])
    $(id).hidden = true;
  $("workbench").hidden = location.hash === "#methodology";
  $("methodology").hidden = !$("workbench").hidden;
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
    if (
      !location.hash.startsWith("#case=") &&
      !(location.hash === "#archive" && imported)
    ) {
      setLanguage(null);
      $("home-brand").prepend(brand);
      await home();
      return;
    }
    header.prepend(brand);
    const snapshot =
      location.hash === "#archive"
        ? imported
        : (data ??
          (await api(caseUrl(decodeURIComponent(location.hash.slice(6))))));
    if (n === revision) {
      render(snapshot);
      if (!compact.matches) $("notes-toggle").click();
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
  $("graph-layout").hidden =
    $("example").hidden =
    $("case-status").hidden =
      false;
  $("copy-link").hidden = !!data.readOnly;
  $("download").hidden = $("save").hidden = !!replaying;
  $("play").hidden = data.status === "running";
  $("end").hidden = !replaying;
  $("case-status").toggleAttribute("data-replaying", !!replaying);
  $("speed-field").hidden = $("position").hidden = !replaying;
  const state = replaying
    ? t("Replay") + " " + (step + 1) + " / " + stops.length
    : outcome(data);
  const interruption = data.status === "failed" && data.error;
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
      $("status").removeAttribute("data-running");
      $("node-claim")?.setAttribute("aria-busy", "false");
      error(t("Connection lost. Reload to check the saved investigation."));
    };
  }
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
      if (!event.detail || event.pointerType === "touch" || timer) select(id);
    },
    () => select(null),
    cards,
    prior,
    camera,
    (links, motion, signal) =>
      pulse(links, cards, $("animate-connections"), motion, signal),
  );
  bindLayout($("graph-layout"), map.dataset.view, (view) =>
    canvas.layout(view, true),
  );
  $("node-claim")?.setAttribute(
    "aria-busy",
    String(current.status === "running" && !current.readOnly),
  );
  pinned.refresh();
  for (const id of Object.keys(cards)) bindPreview($("node-" + id), id);
  const latest = current.events.at(-1);
  if (
    (current.status === "running" || replaying) &&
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
  if (id && timer) pauseReplay();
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
    if (timer) pauseReplay();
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
function hidePreview() {
  $("citation-preview").hidePopover();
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
  const card = b.classList.contains("point");
  const show = () => {
    if (
      card &&
      (!panel.hidden ||
        document.querySelector(":modal") ||
        canvas.captured ||
        timer)
    )
      return;
    const item = byId(id);
    if (!item) return;
    const pop = $("citation-preview");
    if (report.contains($("detail"))) return;
    const host = report.open ? report : $("workbench");
    if (pop.parentNode !== host) host.append(pop);
    const body = node("div");
    body.className = "token-inspector";
    renderInspector(body, item, numbers.get(id), byId(item.parent));
    pop.replaceChildren(pinAction(id, pop), body);
    const r = b.getBoundingClientRect();
    const topEdge = card
      ? Math.max(
          header.getBoundingClientRect().bottom,
          b
            .closest(".canvas")
            .querySelector(".graph-controls")
            .getBoundingClientRect().bottom,
        )
      : 0;
    const bottomEdge = card
      ? Math.min(
          innerHeight,
          b
            .closest(".canvas")
            .querySelector(".minimap-slot")
            .getBoundingClientRect().top,
        )
      : innerHeight;
    const above = r.top - topEdge > bottomEdge - r.bottom;
    pop.style.maxHeight =
      "min(480px,53dvh," +
      Math.max(0, (above ? r.top - topEdge : bottomEdge - r.bottom) - 16) +
      "px)";
    pop.showPopover();
    pop.scrollTop = 0;
    if (result)
      Array.from(body.querySelectorAll(":scope > a"))
        .find((a) => a.href === result.url)
        ?.scrollIntoView({ block: "nearest" });
    pop.style.left =
      Math.max(
        8,
        Math.min(
          r.left + r.width / 2 - pop.offsetWidth / 2,
          innerWidth - pop.offsetWidth - 8,
        ),
      ) + "px";
    pop.style.top =
      Math.max(
        8,
        above ? Math.ceil(r.top) - pop.offsetHeight : Math.floor(r.bottom),
      ) + "px";
    pop.onpointerleave = (e) => {
      if (!b.contains(e.relatedTarget)) hidePreview();
    };
  };
  // Closing an inspector can uncover a card beneath a stationary pointer.
  b.addEventListener(card ? "pointermove" : "pointerenter", (e) => {
    if (
      !e.buttons &&
      e.pointerType !== "touch" &&
      !(card && $("citation-preview").matches(":popover-open"))
    )
      show();
  });
  if (!card) b.onfocus = show;
  b.onblur = b.onpointerleave = (e) => {
    if (!$("citation-preview").contains(e.relatedTarget)) hidePreview();
  };
  if (card) {
    b.addEventListener("pointermove", (event) => {
      if (event.buttons) hidePreview();
    });
  } else {
    b.addEventListener("pointerdown", hidePreview);
    b.addEventListener("click", hidePreview);
  }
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
  if (replaying) {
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
  body.append(qualifiers(e, t));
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
    const link = node("a", caseTitles.get(id) ?? t("Earlier case") + " " + id);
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
function editBudget(isDraft) {
  const sheet = $("budget-sheet");
  const owner = revision;
  $("amount").value = (isDraft ? draftBudget : budget) ?? "";
  $("resume-hint").hidden = isDraft;
  sheet.returnValue = "";
  sheet.onclose = () => {
    if (sheet.returnValue !== "apply" || owner !== revision) return;
    const value = $("amount").value ? Number($("amount").value) : undefined;
    if (isDraft) {
      draftBudget = value;
      const label = value == null ? t("Budget") : money(value);
      $("budget").querySelector("span").textContent = label;
      $("budget").setAttribute(
        "aria-label",
        value == null ? label : t("Budget") + " " + label,
      );
    } else {
      budget = value ?? null;
      render(current);
    }
  };
  sheet.showModal();
}
$("budget").onclick = () => editBudget(true);
$("change-budget").onclick = () => editBudget(false);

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
$("open-json").onclick = () => {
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
    error(t("Choose a saved Armillary case data file."));
  }
};
function download(contents, name, type) {
  const link = node("a", "");
  link.href = URL.createObjectURL(new Blob([contents], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href));
}
$("export-all").onclick = async () => {
  const button = $("export-all");
  button.disabled = true;
  $("export-error").textContent = "";
  try {
    download(
      await api("/api/cases/export"),
      "armillary.zip",
      "application/zip",
    );
  } catch {
    $("export-error").textContent = t("Export failed. Try again.");
  } finally {
    button.disabled = false;
  }
};
$("save").onclick = () => {
  $("menu").hidePopover();
  download(archive(current), "case.json", "application/json");
};
$("download").onclick = () => {
  $("menu").hidePopover();
  download(graphJSON(current), "graph.jsonld", "application/ld+json");
};
$("copy-link").onclick = async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    $("copy-link").querySelector("span").textContent = t(
      account.enabled ? "Copied" : "Copied · opens on this device",
    );
  } catch {
    error(
      t(
        account.enabled
          ? "Copy the address from your browser."
          : "Copy this local address from your browser.",
      ),
    );
  }
};
$("menu").addEventListener("toggle", (event) => {
  if (event.newState === "closed") $("advanced").open = false;
  $("copy-link").querySelector("span").textContent = t(
    account.enabled ? "Copy private case link" : "Copy local case link",
  );
});
function pauseReplay() {
  clearInterval(timer);
  timer = null;
  setPlayback(false);
}
$("end").innerHTML = icon("end");
function setPlayback(playing) {
  const play = $("play");
  play.title = playing ? t("Pause") : replaying ? t("Play") : t("Replay");
  play.setAttribute("aria-label", play.title);
  if (replaying) play.innerHTML = icon(playing ? "pause" : "play");
  else play.textContent = play.title;
}
function startPlayback() {
  clearInterval(timer);
  setPlayback(true);
  timer = setInterval(() => showStep(step + 1), 850 / Number($("speed").value));
}
$("speed").onchange = () => {
  if (timer) startPlayback();
};
function showStep(i) {
  selected = undefined;
  step = i;
  $("position").value = i;
  render({
    ...replaying,
    readOnly: true,
    status: "replaying",
    events: replaying.events.slice(0, stops[step]),
  });
  if (step === stops.length - 1) pauseReplay();
}
$("position").oninput = () => {
  pauseReplay();
  showStep(Number($("position").value));
};
$("play").onclick = () => {
  if (timer) return pauseReplay();
  if (!replaying || step === stops.length - 1) {
    replaying = current.readOnly && replaying ? replaying : current;
    stops = replayStops(replaying.events);
    $("position").max = stops.length - 1;
    showStep(0);
  }
  if (step < stops.length - 1) {
    startPlayback();
  }
};
$("end").onclick = () => {
  const original = replaying;
  replaying = null;
  pauseReplay();
  render(original);
};
const viewRow = document.querySelector("#example .graph-controls .control-row");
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
  if (timer) pauseReplay();
  hidePreview();
  knowledge.show(current, t, numbers);
};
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
  setPlayback(!!timer);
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
const account = hostedControls(api, (key) => t(key), home);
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
