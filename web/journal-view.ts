import type { SearchResult } from "../domain/events.ts";
import type { Translate } from "./journal.ts";
import { assessment } from "../projections/assessment.ts";
export type Chip = {
  id: string;
  title: string;
  code: string;
  icon: string;
  open: (trigger: HTMLButtonElement) => void;
  preview?: (button: HTMLButtonElement) => () => void;
};
export type Citation = (id: string, result?: SearchResult) => Chip;
export type LogOptions = {
  chip: (id: string) => Chip;
  citation?: Citation;
  openReport: () => void;
  view?: ReturnType<typeof assessment>;
  t?: Translate;
};
// Hidden drawers have no scroll geometry. Keep the reader's position across
// hidden updates and apply it once the log has a viewport again.
export function followLog(container: HTMLElement) {
  let offset: number | null = null;
  let restored: number | undefined;
  const atEnd = (top: number) =>
    Math.ceil(top + container.clientHeight) >= container.scrollHeight;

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
  const resize = new ResizeObserver(restore);
  resize.observe(container);
  // Reopening within a single frame can leave the measured size unchanged.
  // Follow visibility changes as well as actual changes to the viewport.
  const visibility = new MutationObserver(restore);
  for (const element of [container, container.closest("aside")!])
    visibility.observe(element, { attributeFilter: ["hidden"] });
  return {
    before(next: string) {
      if (container.dataset.case !== next) offset = null;
      else remember();
    },
    restore,
    destroy() {
      resize.disconnect();
      visibility.disconnect();
      container.removeEventListener("scroll", remember);
    },
  };
}
