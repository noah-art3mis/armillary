import type { Comparison } from "./reference.ts";
import { mount, unmount, flushSync } from "svelte";
import Journal from "./Journal.svelte";
import Report from "./Report.svelte";
import type { Translate, LogState, ReportState } from "./journal.ts";
import { assessment } from "../projections/assessment.ts";
import { classification, reportModel, coverageRows } from "./report-content.ts";
import type { costSummary } from "./costs.ts";
import { english } from "./language.ts";
export type LogOptions = {
  chip: (id: string, title?: string) => HTMLButtonElement;
  citation: (id: string) => HTMLButtonElement;
  openReport: () => void;
  view?: ReturnType<typeof assessment>;
  t?: Translate;
};
// Hidden drawers have no scroll geometry. Keep the reader's position across
// hidden updates and apply it once the log has a viewport again.
export function installLog(container: HTMLElement) {
  let offset: number | null = null;
  let restored: number | undefined;
  const atEnd = (top: number) =>
    Math.ceil(top + container.clientHeight) >= container.scrollHeight;

  const reading = new Set<string>();
  function remember() {
    if (!container.clientHeight) return;
    const top = container.scrollTop;
    // A programmatic scroll may arrive after the tabs have resized the log.
    // Only the reader moving away from the restored position cancels follow.
    if (top === restored) return;
    restored = undefined;
    offset = atEnd(top) ? null : top;
  }
  function restore() {
    if (!container.clientHeight) return;
    container.scrollTop = offset ?? container.scrollHeight;
    restored = container.scrollTop;
    // A shorter frame (e.g. the first replay step) can bring the end back into view.
    if (atEnd(restored)) offset = null;
  }
  container.addEventListener("scroll", remember);
  new ResizeObserver(restore).observe(container);
  // Reopening within a single frame can leave the measured size unchanged.
  // Follow visibility changes as well as actual changes to the viewport.
  const visibility = new MutationObserver(restore);
  for (const element of [container, container.closest("aside")!])
    visibility.observe(element, { attributeFilter: ["hidden"] });
  return (state: LogState, options: LogOptions) => {
    if (container.dataset.case !== state.id) {
      offset = null;
      reading.clear();
    } else remember();
    renderLog(container, state, options, reading);
    restore();
  };
}

const logs = new WeakMap<HTMLElement, ReturnType<typeof mount>>();
export function renderLog(
  container: HTMLElement,
  state: LogState,
  options: LogOptions,
  reading?: Set<string>,
) {
  const expanded = new Set<string>();
  if (container.dataset.case === state.id) {
    for (const detail of container.querySelectorAll<HTMLDetailsElement>(
      "details[open][data-disclosure]",
    )) {
      const id = detail.dataset.disclosure;
      if (id) expanded.add(id);
    }
  }
  const previous = logs.get(container);
  if (previous) void unmount(previous);
  container.dataset.case = state.id;
  logs.set(
    container,
    mount(Journal, {
      target: container,
      props: { state, options, expanded, reading },
    }),
  );
  flushSync();
}
const reports = new WeakMap<HTMLElement, ReturnType<typeof mount>>();
export function clearReport(container: HTMLElement) {
  const report = reports.get(container);
  if (report) {
    void unmount(report);
    reports.delete(container);
  }
  container.replaceChildren();
}
export function renderReport(
  container: HTMLElement,
  state: ReportState,
  {
    chip,
    loadReference,
    t = english,
    billing,
    view: result = assessment(state.events),
  }: {
    chip: LogOptions["citation"];
    loadReference?: () => Promise<Comparison>;
    t?: Translate;
    view?: ReturnType<typeof assessment>;
    billing: ReturnType<typeof costSummary>;
  },
) {
  const { investigation, verdict } = result;
  const included = new Set(investigation);
  const later = coverageRows(
    state.events.filter((e) => !included.has(e)),
    t,
  );
  const model = reportModel(state, t, result);
  const dialog = container.closest("dialog")!;
  dialog.dataset.verdict = classification(verdict);
  dialog.querySelector("#report-title")!.textContent =
    model.conclusion || state.title;
  const historyOpen = !!container.querySelector(".report-history[open]");
  const coverageOpen = !!container.querySelector(".report-coverage[open]");
  const costsOpen = !!container.querySelector(".report-costs[open]");
  clearReport(container);
  reports.set(
    container,
    mount(Report, {
      target: container,
      props: {
        state: { ...state, events: investigation },
        result,
        model,
        later,
        chip,
        t,
        billing,
        loadReference,
        historyOpen,
        coverageOpen,
        costsOpen,
      },
    }),
  );
}
