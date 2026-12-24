import { trackHeight } from "../prototype/chrome.ts";
import { workbenchControls } from "../ui/graph-state.svelte.ts";
import { graphTools } from "./controls.ts";
import type { Translate } from "./panel-search.ts";
import type { Investigation } from "./workspace.ts";
import { flushSync, untrack } from "svelte";
import { caseGraph } from "./case-graph.ts";
import { composer } from "./composer.ts";
import type { View, Selection, Workbench } from "./workbench.ts";
import { navigation } from "./navigation.ts";
import { createInspector } from "./inspector.ts";
import { installHome } from "./home.ts";
import { workspace, money } from "./workspace.svelte.ts";

import { homeSky } from "./sky.ts";
import { hidePreview } from "../prototype/preview.ts";
import { mountMethodology } from "../prototype/methodology.ts";
import { transport } from "./transport.ts";
import { comparison } from "./reference.ts";
import { labels } from "../ui/labels.svelte.ts";
import { english, languageFor, translate } from "./language.ts";
import { costPopover, costSummary } from "./costs.ts";
import { impact } from "./events.ts";
import { reportDialog } from "./panels.ts";
import { installDrawers } from "../prototype/drawers.ts";

import { transfers } from "./transfers.svelte.ts";

import { element as $ } from "./elements.ts";

import { live } from "./mount.ts";
import { graphState } from "../ui/graph-state.svelte.ts";
import { journal } from "./journal.ts";
const { showMethodology } = mountMethodology();
let t: Translate = english;

const compact = matchMedia("(max-width: 959px)");
document.body.classList.add("case-panels");

workspace.onInspect = (id) => {
  drawers.reveal(id);
  select(id);
};
const sheet = () => live.investigationSheet();
function connectDrawers() {
  const drawers = installDrawers({
    get open() {
      return workspace.notesOpen;
    },
    setOpen(open) {
      flushSync(() => (workspace.notesOpen = open));
    },
  });
  workspace.showNotes = drawers.show;
  workspace.closeNotes = drawers.dismiss;
  return drawers;
}
let drawers = connectDrawers();

let imported: Investigation | undefined;
const costs = costPopover($("spent"), $("cost-details"));
const { api, watch, disconnect } = transport((key: string) => t(key));
const byId = (id: Selection) =>
  id ? untrack(() => workspace.snapshot?.index.get(id)) : undefined;
function active() {
  if (!workspace.view) throw new Error("No investigation open");
  return workspace.view;
}
function error(message: string) {
  workspace.error = message;
}
async function operation(
  control: HTMLButtonElement,
  task: () => Promise<void>,
) {
  if (workspace.pending.has(control)) return;
  const owner = getRevision();
  error("");
  workspace.pending.add(control);
  try {
    await task();
  } catch (e) {
    if (owner === getRevision())
      error(e instanceof Error ? e.message : String(e));
  } finally {
    workspace.pending.delete(control);
  }
}

function render(data: View) {
  const replaying = workspace.playback?.original;
  setLanguage(replaying ?? data);
  const snapshot = workspace.show(data, t);
  hidePreview();

  workspace.billing = costSummary(
    replaying ?? data,
    workspace.budget,
    money,
    t,
    document.documentElement.lang,
  );

  error(workspace.interruption ? "" : t(data.error ?? ""));
  const running = data.status === "running";
  workspace.comparison = comparison(data, api, account.enabled);
  workspace.journal = {
    view: snapshot,
    t,
    chip,
    openReport: live.openReport,
    citation,
  };
  // The graph reads toolbar geometry and journal positions synchronously.
  flushSync();
  costs.refresh();
  const step = workspace.playback && journal(data.events, snapshot).at(-1);
  graphState.step =
    step && !step.errors && !data.failures?.length ? step.event.id : undefined;
  graph.draw();
  detail();
  if (!running) disconnect();
  else
    watch(
      data,
      (state: Investigation) => {
        if ((state.revision ?? 0) >= (workspace.view?.revision ?? 0))
          render(state);
      },
      () => {
        workspace.lost = true;
        graphState.lost = true;
        error(t("Connection lost. Reload to check the saved investigation."));
      },
    );
}
function detail() {
  graphState.affected = new Set(impact(active().events, workspace.selected));
  inspect(byId(workspace.selected));
}
const allowMotion = matchMedia("(prefers-reduced-motion: no-preference)");
const navigateSky = homeSky(
  document.querySelector<HTMLCanvasElement>("canvas.sky")!,
  allowMotion,
);
workspace.onRun = (control) =>
  send(
    control,
    active().status === "running"
      ? { action: "pause" }
      : { action: "resume", budget: workspace.budget ?? null },
  );

workspace.escape = (event) => {
  if (event.key !== "Escape") return;
  if ($("citation-preview").matches(":popover-open")) {
    event.preventDefault();
    hidePreview();
    return;
  }
  if (document.querySelector(":modal,:popover-open")) return;
  if (!drawers.escape(!workspace.detail) && workspace.selected)
    workspace.dismiss();
};
transfers.session = {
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
};
workspace.onFrame = render;

const { navigate, revision: getRevision } = navigation({
  api,
  disconnect,
  navigateSky,
  showMethodology,
  selection: () => workspace.selected,
  current: () => workspace.view,
  hosted: () => account.enabled,
  archive: () => imported,
  dismiss() {
    pinned.clear();
    costs.hide();
  },
  reset() {
    drawers.hideAll();
    graph.reset();
    draft.reset();
  },
  home() {
    setLanguage(null);
    return home();
  },
  showCase(data, returnId) {
    render(data);
    if (!compact.matches) drawers.show(true);
    if (returnId && byId(returnId)) select(returnId);
  },
  error,
});
const { account, home, caseTitle } = installHome({
  api,
  operation,
  error,
  navigate,
  t: (key) => t(key),
  get revision() {
    return getRevision();
  },
  get current() {
    return workspace.view;
  },
});
const translateKey: Translate = (key) => t(key);
const view: Workbench = {
  get snapshot() {
    if (!workspace.snapshot) throw new Error("No investigation open");
    return workspace.snapshot;
  },
  current: active,
  selection: () => workspace.selected,
  byId,
  numberFor: (id) => untrack(() => workspace.numbers.get(id)!),
};
const graph = caseGraph({
  view,
  t: translateKey,
  sheet,
  detail,
  changeSelection(id) {
    workspace.selected = id;
  },
  refreshPins: () => pinned.refresh(),
  bindPreview: (button, id) => bindPreview(button, id),
});
const { select } = graph;
const draft = composer({
  view,
  select,
  t: translateKey,
  compact,
  sheet,
  api,
  revision: getRevision,
  error,
  operation,
  render,
});
const { send, prepareCorrection } = draft;
workspace.send = send;
workspace.clearSelection = () => select(null);
function connectPanels() {
  const stopHeight = trackHeight(
    $("case-summary"),
    $("example"),
    "--claim-height",
  );
  const stopTools = graphTools();
  const dialog = reportDialog($<HTMLDialogElement>("report"), {
    select,
    clearPins: (host) => pinned.clear(host),
  });
  return {
    dialog,
    destroy() {
      stopHeight();
      stopTools();
      dialog.destroy();
    },
  };
}
let panels = connectPanels();
workbenchControls.reconnect = () => {
  if (panels.dialog.report.isConnected) return;
  panels.destroy();
  drawers.destroy();
  drawers = connectDrawers();
  panels = connectPanels();
  if (workspace.view) {
    graph.draw();
    detail();
  }
};
const {
  pinned,
  inspect,
  describe,
  dismiss,
  bindPreview,
  chip,

  citation,
} = createInspector({
  view,
  graph,
  t: translateKey,
  caseTitle,
  money,
  dialog: () => panels.dialog,
  reveal: (id) => drawers.reveal(id),
  prepareCorrection,
  send,
});
let locale: string | undefined;
function setLanguage(data: View | null) {
  const next = languageFor(data, workspace.preference, navigator.language);
  if (next === locale) return;
  document.documentElement.lang = locale = next;
  t = translate(locale);
  workspace.t = t;
  workspace.locale = next;
  labels.t = t;
}
workspace.onLanguage = () => {
  $("menu").hidePopover();
  if (workspace.view) render(workspace.view);
  else {
    setLanguage(null);
    home().catch((e) => error(e instanceof Error ? e.message : String(e)));
  }
};
workspace.describe = describe;
workspace.dismiss = dismiss;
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
