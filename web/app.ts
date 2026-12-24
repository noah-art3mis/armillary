import type { Action } from "../application/session.ts";
import type { InvestigationEvent, SearchResult } from "../domain/events.ts";
import type { Cards, Translate } from "./panel-search.ts";
import type { Investigation, ReplayFrame } from "./workspace.ts";

import { installControls, graphTools } from "./controls.ts";
import {
  destination,
  closeTransientDialogs,
  followLocation,
} from "./navigation.ts";
import { createInspector } from "./inspector.ts";
import { installHome } from "./home.ts";
import { workspace } from "./workspace.svelte.ts";
import { pinnedCards } from "./pinned.js";
import { evidenceCards, knowledgeDialog } from "./projections.js";
import { homeSky } from "./sky.js";
import { bindPopover, hidePreview } from "../prototype/preview.js";
import {
  showMethodology,
  useMethodInspector,
} from "../prototype/methodology.js";
import { transport, caseUrl } from "./transport.ts";
import { partition } from "../domain/history.ts";
import { appendReference } from "./hosted.js";
import { bindLabels, english, languageFor, translate } from "./language.js";
import { annotateAnswer } from "./answer-links.js";

import { costPopover, costSummary } from "./costs.js";

import { pulse } from "./pulse.js";
import { graph } from "../prototype/graph.js";
import { extractedLink, thread } from "../projections/graph.ts";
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
import { reportDialog, investigationSheet } from "./panels.ts";
import { installDrawers } from "../prototype/drawers.js";

import { reportText } from "./journal.ts";
import { installLog, renderReport, clearReport } from "./journal-view.ts";

import { installTransfers } from "./transfers.ts";
import { renderTokens } from "./tokens.js";
import { icon, nodeTypes } from "./icons.ts";
import { element as $, node, button } from "./elements.ts";

type View = Investigation | ReplayFrame;
type Selection = string | null | undefined;
type MethodNode = {
  code: string;
  kind: string;
  label: string;
  detail?: string;
  href?: string;
};
type WorkspaceCards = Cards &
  Record<string, { kind: string; label: string; code: string }>;
type GraphLink = {
  target: { id: string };
  el: SVGPathElement;
  gradient: SVGLinearGradientElement;
};

let t: Translate = english;
const message = $<HTMLTextAreaElement>("message");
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
const report = $<HTMLDialogElement>("report");
reportDialog(report);
const sheet = investigationSheet((id) => {
  drawers.reveal(id);
  select(id);
});
const knowledge = knowledgeDialog((id: string) => {
  drawers.reveal(id);
  select(id);
});
const drawers = installDrawers(chip, undefined, [], sheet.draw);
new ResizeObserver(([entry]) => {
  $("example").style.setProperty(
    "--claim-height",
    entry.target.getBoundingClientRect().height + "px",
  );
}).observe($("case-summary"));

let cards: WorkspaceCards = {};
let imported: Investigation | undefined;
const money = (n: number) =>
  Number(n).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 6,
  });
const costs = costPopover($("spent"), $("cost-details"));
const { api, watch, disconnect } = transport((key: string) => t(key));
let current: View | undefined,
  canvas: ReturnType<typeof graph> | null,
  selected: Selection,
  target: Selection,
  budget: number | null | undefined,
  activity = false,
  revision = 0;
const expanded = new Set<string>();
let allBranches = false;
const byId = (id: Selection) => current?.events.find((e) => e.id === id);
function active() {
  if (!current) throw new Error("No investigation open");
  return current;
}
const camera: {
  held: boolean;
  positions?: Map<string, { x: number; y: number }>;
  projection?: boolean;
  hold(): void;
} = {
  held: false,
  hold() {
    camera.held = true;
  },
};
function error(message: string) {
  $("error").textContent = message;
  $("error").hidden = !message;
}
async function operation(
  control: HTMLButtonElement,
  task: () => Promise<void>,
) {
  if (control.disabled) return;
  const owner = revision;
  error("");
  control.disabled = true;
  try {
    await task();
  } catch (e) {
    if (owner === revision) error(e instanceof Error ? e.message : String(e));
  } finally {
    control.disabled = false;
  }
}
let numbers = new Map<string, string>();
installControls();
const header = document.querySelector("#workbench header")!;
const brand = header.querySelector("h1")!;
brand.append(document.querySelector(".beta-label")!);
document
  .querySelector("#home-footer nav")!
  .prepend(header.querySelector(".byline")!);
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
  $<HTMLSelectElement>("theme").value =
    $<HTMLSelectElement>("theme").value === "Antares" ? "Polaris" : "Antares";
  $<HTMLSelectElement>("theme").dispatchEvent(new Event("change"));
  tokens();
};
$("show-tokens").onclick = () =>
  ($<HTMLAnchorElement>("tokens-back").hash = location.hash || "#start");
let methodPin: { hash: string; id: string } | undefined;
async function navigate(data?: Investigation) {
  const fromCase = !!current && !$("example").hidden && !$("workbench").hidden;
  const returning = methodPin;
  methodPin =
    location.hash === "#methodology" && selected
      ? {
          hash: document.querySelector<HTMLAnchorElement>("#methodology > a")!
            .hash,
          id: selected,
        }
      : undefined;
  const n = ++revision;
  disconnect();
  const route = destination(location.hash, account.enabled, !!imported);
  if (route === "tokens") workspace.pause();
  else workspace.clear();
  const toCase = route === "case" || route === "archive";
  const toHome = route === "home";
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
  pinned.clear();
  closeTransientDialogs();
  hidePreview();
  costs.hide();
  $("token-page").hidden = route !== "tokens";
  if (route === "tokens") {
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
  clearReport($("report-content"));
  $<HTMLDialogElement>("relations").close();
  $("menu").hidePopover();
  $("detail").hidden = true;
  for (const id of ["save", "download", "copy-link", "spent", "replay"])
    $(id).hidden = true;
  $("workbench").hidden = route === "methodology";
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
      route === "archive"
        ? imported!
        : (data ??
          (await api(caseUrl(decodeURIComponent(location.hash.slice(6))))));
    if (n === revision) {
      render(snapshot);
      if (!compact.matches) $("notes-toggle").click();
      if (returning?.hash === location.hash && byId(returning.id))
        select(returning.id);
    }
  } catch (e) {
    if (n === revision) error(e instanceof Error ? e.message : String(e));
  }
}
followLocation(navigate, disconnect);
function render(data: View) {
  const replaying = workspace.playback?.original;
  setLanguage(replaying ?? data);
  const { verdict } = partition(data.events);
  if (
    selected &&
    current &&
    current !== data &&
    partition(current.events).verdict?.id === selected
  )
    selected = verdict?.id;
  if (data !== current && !replaying && current?.status !== "replaying")
    budget = data.budget;
  current = data;
  hidePreview();
  numbers = new Map(data.events.map((e, i) => [e.id, number(i + 1)]));
  workspace.show(data, t);
  $("example").hidden = $("spent").hidden = false;
  $("copy-link").hidden = !!data.readOnly;
  $("download").hidden = $("save").hidden = !!replaying;
  $("replay").hidden = !workspace.actions?.replay;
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
  error(workspace.interruption ? "" : t(data.error ?? ""));
  const running = data.status === "running";
  $("open-report").hidden = false;
  $("open-report").textContent = verdict
    ? t("Open report")
    : t("Provisional report");
  $("compose").hidden = !workspace.actions?.compose;
  $("case-title").textContent = $("case-title").title = data.title;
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
      (state: Investigation) => {
        if ((state.revision ?? 0) >= (current?.revision ?? 0)) render(state);
      },
      () => {
        workspace.lost = true;
        document
          .getElementById("node-claim")
          ?.setAttribute("aria-busy", "false");
        error(t("Connection lost. Reload to check the saved investigation."));
      },
    );
}
function draw() {
  const current = active();
  if (canvas?.captured) {
    canvas.captured.addEventListener("lostpointercapture", refreshAfterDrag, {
      once: true,
    });
    return;
  }
  hidePreview();
  const focus = document.activeElement?.closest(".point")?.id;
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
  toggle.querySelector("span")!.textContent = expanded.size
    ? t("Collapse all")
    : t("Expand all");
  toggle
    .querySelector("path")!
    .setAttribute(
      "d",
      expanded.size ? "M6 4l6 6 6-6M6 20l6-6 6 6" : "M6 9l6-6 6 6M6 15l6 6 6-6",
    );
  canvas = graph(
    map,
    (id: string, event: PointerEvent) => {
      if (!event.detail || event.pointerType === "touch" || workspace.playing)
        select(id);
    },
    () => select(null),
    cards,
    prior,
    camera,
    (links: GraphLink[], motion: MediaQueryList, signal: AbortSignal) =>
      pulse(links, cards, $("animate-connections"), motion, signal),
  );
  document
    .getElementById("node-claim")
    ?.setAttribute(
      "aria-busy",
      String(current.status === "running" && !current.readOnly),
    );
  pinned.refresh();
  for (const id of Object.keys(cards)) bindPreview($("node-" + id), id);
  const latest = current.events.at(-1);
  if (
    (current.status === "running" || workspace.playback) &&
    latest?.actor &&
    ["investigator", "reader", "reviewer"].includes(latest.actor)
  )
    document
      .getElementById("node-" + latest.id)
      ?.setAttribute("data-agent", "");
  canvas.select(selected);
  if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
  sheet.update(current, t, cards, selected);
}
function refreshAfterDrag(event: Event) {
  // Let the browser dispatch the click before replacing its target.
  requestAnimationFrame(() => {
    if (event.target instanceof Node && event.target.isConnected) draw();
  });
}
function select(id: Selection) {
  const current = active();
  if (id) workspace.pause();
  hidePreview();
  const leavingLink = selected !== id && extractedLink(byId(selected));
  selected = id;
  const reveal = id && !cards[id];
  if (reveal && camera.projection) camera.projection = undefined;
  if (reveal) expanded.add(thread(current.events, id)!);
  if (reveal || leavingLink) draw();
  else sheet.update(current, t, cards, selected);
  canvas?.select(id);
  drawers.select(id);
  detail();
  if (id) $("inspector").focus({ preventScroll: true });
}
function chip(id: string) {
  return eventButton(id);
}
function eventButton(id: string, text?: string) {
  const event = byId(id);
  if (event) text ??= eventTitle(event, t);
  const b = button(text || t("Unavailable"), () => {
    if (!byId(id)) return;
    $<HTMLDialogElement>("relations").close();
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
  t: (key: string) => t(key),
  byId,
  render(body: HTMLElement, item: InvestigationEvent) {
    if (inspectContents(body, item))
      body.append(button(t("Connections"), () => showConnections(item.id)));
  },
});
function pinAction(id: string, anchor: HTMLElement) {
  const pin = button(t("Pin"), () => {
    workspace.pause();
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
function citation(id: string, result?: SearchResult) {
  const b = chip(id),
    item = byId(id)!;
  b.classList.add("citation");
  const label = result
    ? t("Search result") + " · " + result.title
    : eventTitle(item, t);
  b.setAttribute("aria-label", "#" + numbers.get(id) + " " + label);
  if (result)
    b.addEventListener("click", () => {
      const target = Array.from(
        $("inspector").querySelectorAll<HTMLAnchorElement>(":scope > a"),
      ).find((a) => a.href === result.url);
      target?.focus();
      target?.scrollIntoView({ block: "nearest" });
    });
  b.replaceChildren();
  b.innerHTML = icon(item.type, item.relation);
  b.append(numbers.get(id)!);
  bindPreview(b, id, result);
  return b;
}
function bindPreview(b: HTMLElement, id: string, result?: SearchResult) {
  bindPopover(
    b,
    (body: HTMLElement) => {
      if (
        b.classList.contains("point") &&
        (canvas?.captured || workspace.playing)
      )
        return;
      const item = byId(id);
      if (!item || report.contains(panel)) return;
      renderInspector(body, item, numbers.get(id)!, byId(item.parent));
      body.prepend(pinAction(id, $("citation-preview")));
      return report.open ? report : $("workbench");
    },
    result,
  );
}
const renderConversation = installLog($("conversation"));
function notes() {
  const current = active();
  renderConversation(current, {
    t,
    chip: eventButton,
    activity,
    openActivity(id) {
      $("activity").click();
      const row = $("conversation").querySelector<HTMLElement>(
        '[data-event="' + CSS.escape(id) + '"]',
      )!;
      row.tabIndex = -1;
      row.focus({ preventScroll: true });
      row.scrollIntoView({ block: "center" });
    },
    openReport: () => $("open-report").click(),
    citation,
  });
  if (workspace.playback) {
    const row = $("conversation").lastElementChild;
    row?.setAttribute("aria-current", "step");
    if (row instanceof HTMLElement)
      document
        .getElementById("node-" + row.dataset.event)
        ?.setAttribute("aria-current", "step");
  }
  drawers.select(selected);
}
function prepareCorrection(id: string, text: string) {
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
  const current = active();
  let ids: string[];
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
  const current = active();
  syncTarget();
  const e = byId(selected);
  const affected = new Set(impact(current.events, selected));
  for (const id of Object.keys(cards))
    document
      .getElementById("node-" + id)
      ?.toggleAttribute("data-affected", affected.has(id));
  $("detail").hidden = !e;
  if (e) inspect(e);
}
function inspect(e: InvestigationEvent) {
  const current = active();
  const branch = thread(current.events, e.id)!;
  $("expand").textContent = expanded.has(branch)
    ? t("Collapse branch")
    : t("Expand branch");
  const body = $("inspector");
  if (body.dataset.event !== e.id) $("detail").scrollTop = 0;
  body.dataset.event = e.id;
  body.tabIndex = -1;
  $("detail").hidden = false;
  $("connections").hidden = !inspectContents(body, e);
  body.querySelector("h3")!.id = "detail-title";
  body.querySelector("h3")!.after(pinAction(e.id, panel));
}
function inspectContents(body: HTMLElement, e: InvestigationEvent) {
  const current = active();
  renderInspector(
    body,
    e,
    numbers.get(e.id)!,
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
$("connections").onclick = () => selected && showConnections(selected);
function showConnections(id: string) {
  const current = active();
  $("relations-title").textContent = eventTitle(byId(id), t);
  $("relationships").replaceChildren(
    ...connections(current.events, id).flatMap((r) => [
      node("small", t(r.label)),
      chip(r.id),
    ]),
  );
  $<HTMLDialogElement>("relations").showModal();
}
$("close-relations").onclick = () => $<HTMLDialogElement>("relations").close();
$("branches-toggle").onclick = () => {
  allBranches = !expanded.size;
  expanded.clear();
  draw();
  if (selected && !cards[selected]) select(thread(active().events, selected));
  else if (selected) detail();
};
$("expand").onclick = () => {
  allBranches = false;
  if (!selected) return;
  const branch = thread(active().events, selected)!;
  if (expanded.has(branch)) expanded.delete(branch);
  else expanded.add(branch);
  draw();
  if (!document.getElementById("node-" + selected)) select(branch);
  else detail();
};
$("activity").onclick = () => {
  activity = !activity;
  $("activity").setAttribute("aria-pressed", String(activity));
  notes();
};
const panel = $("detail"),
  panelHome = panel.parentNode!;
let returnChip: HTMLButtonElement | undefined;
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
  document.getElementById("node-" + id)?.focus({ preventScroll: true });
};
$("clear").onclick = () => {
  target = message.value ? null : undefined;
  select(null);
};
const allowMotion = matchMedia("(prefers-reduced-motion: no-preference)");
const navigateSky = homeSky(document.querySelector("canvas.sky"), allowMotion);
let messageResize: Animation | undefined;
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
let messageWidth: number | undefined;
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
function send(control: HTMLButtonElement, payload: Action) {
  if (!current || current.readOnly) return;
  const n = revision;
  return operation(control, async () => {
    const response = await api(caseUrl(active().id), payload);
    if (n !== revision) return;
    if (payload.text && message.value.trim() === payload.text) {
      message.value = "";
      sizeMessage();
      target = undefined;
    }
    if (response.revision! >= (current?.revision ?? 0)) render(response);
  });
}
$("compose").onsubmit = (e) => {
  e.preventDefault();
  const text = message.value.trim();
  if (!text) return;
  let ids: string[];
  try {
    ids = references(active().events, text);
  } catch (e) {
    error(e instanceof Error ? e.message : String(e));
    return;
  }
  send($<HTMLButtonElement>("send"), {
    action: "message",
    text,
    target: ids[0] ?? (target === undefined ? selected : target) ?? undefined,
  });
};
$<HTMLButtonElement>("run").onclick = () =>
  send(
    $<HTMLButtonElement>("run"),
    active().status === "running"
      ? { action: "pause" }
      : { action: "resume", budget: budget ?? null },
  );
$("change-budget").onclick = () => {
  const sheet = $<HTMLDialogElement>("budget-sheet");
  const owner = revision;
  $<HTMLInputElement>("amount").value = String(budget ?? "");
  sheet.returnValue = "";
  sheet.onclose = () => {
    if (sheet.returnValue !== "apply" || owner !== revision) return;
    budget = $<HTMLInputElement>("amount").value
      ? $<HTMLInputElement>("amount").valueAsNumber
      : null;
    render(active());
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
document.querySelector<HTMLAnchorElement>(".method-link")!.onclick = () => {
  document.querySelector<HTMLAnchorElement>("#methodology > a")!.hash =
    location.hash || "#start";
};
$("copy-report").onclick = async () => {
  try {
    await navigator.clipboard.writeText(reportText(active(), t));
    $("copy-status").textContent = t("Copied");
  } catch {
    $("copy-status").textContent = t(
      "Copy failed. Select the report text to copy it manually.",
    );
  }
};
installTransfers({
  api,
  error,
  t: (key) => t(key),
  get current() {
    return active();
  },
  get hosted() {
    return account.enabled;
  },
  open(value) {
    imported = value;
    history.pushState(null, "", "#archive");
    navigate();
  },
});
workspace.onFrame = (frame) => {
  if (frame.status === "replaying") selected = undefined;
  render(frame);
};
$("replay").onclick = () => {
  $("menu").hidePopover();
  workspace.toggle();
};
const viewRow = graphTools();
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
  workspace.pause();
  hidePreview();
  knowledge.show(current, t, numbers);
};
const { account, home, caseTitle } = installHome({
  api,
  operation,
  error,
  navigate,
  t: (key) => t(key),
  get revision() {
    return revision;
  },
  get current() {
    return current;
  },
});
const renderInspector = createInspector({
  t: (key) => t(key),
  money,
  caseTitle,
  annotate(prose, item) {
    if (current && byId(item.id) === item)
      annotateAnswer(prose, current.events, citation);
  },
});
const language = $<HTMLSelectElement>("language"),
  applyLabels = bindLabels(document.body);
const preferenceKey = "armillary.language";
try {
  language.value = localStorage.getItem(preferenceKey) || "auto";
} catch {}
if (!language.value) language.value = "auto";
let locale: string | undefined;
function setLanguage(data: View | null) {
  const next = languageFor(data, language.value, navigator.language);
  if (next === locale) return;
  document.documentElement.lang = locale = next;
  t = translate(locale);
  applyLabels(t);
}
language.onchange = () => {
  try {
    localStorage.setItem(preferenceKey, language.value);
  } catch {}
  $("menu").hidePopover();
  if (current) render(current);
  else {
    setLanguage(null);
    home().catch((e) => error(e instanceof Error ? e.message : String(e)));
  }
};
useMethodInspector((body: HTMLElement, item: MethodNode) =>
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
    error(t(e instanceof Error ? e.message : String(e)));
  }
}
boot();
