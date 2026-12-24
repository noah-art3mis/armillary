import { element as $ } from "../web/elements.ts";
import { graphState } from "../ui/graph-state.svelte.ts";
import type { Card } from "./graph.ts";

export type Index = Record<
  string,
  Card & { groupName?: string; group?: string; indexStatus?: string }
>;

export function installDrawers(state: {
  readonly open: boolean;
  setOpen(open: boolean): void;
  members?: WeakMap<HTMLElement, string[]>;
}) {
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  const panel = $("notes"),
    toggle = $("notes-toggle"),
    close = $("notes-close");
  const compact = matchMedia("(max-width: 959px)");
  let highlighted: HTMLElement | null | undefined;
  function preview(target?: HTMLElement | null) {
    if (highlighted === target) return;
    highlighted = target;
    const members = target && state.members?.get(target);
    if (members) graphState.preview = new Set(members);
    else if (target?.matches("summary[data-kind]")) {
      const matches = target.parentElement!.querySelectorAll<HTMLElement>(
        ".case-match[data-node]",
      );
      graphState.preview = new Set(
        Array.from(matches, (item) => item.dataset.node!),
      );
    } else
      graphState.preview = new Set(
        target?.dataset.node ? [target.dataset.node] : [],
      );
  }
  function sync() {
    const covered = compact.matches && state.open;
    if (covered) close.focus({ preventScroll: true });
  }
  function show(open: boolean) {
    state.setOpen(open);
    if (!open) preview();
    sync();
  }
  function dismiss() {
    show(false);
    toggle.focus();
  }
  function hideAll() {
    show(false);
  }
  panel.onpointermove = panel.onpointerover = ({ target }) =>
    preview(
      (target as Element).closest<HTMLElement>(".chip,[data-kind]") ||
        (target as Element)
          .closest<HTMLElement>(".entry")
          ?.querySelector(".chip"),
    );
  panel.onpointerleave = () =>
    preview(panel.querySelector(".chip:focus-visible,h4:focus-visible"));
  panel.addEventListener(
    "focusin",
    ({ target }) =>
      preview((target as Element).closest<HTMLElement>(".chip,[data-kind]")),
    { signal },
  );
  // Removing a focused search result can fire focusout during a Svelte render.
  // Let the next focusin choose its highlight before clearing a departed focus.
  panel.addEventListener(
    "focusout",
    () => {
      queueMicrotask(() => {
        if (!signal.aborted && !panel.contains(document.activeElement))
          preview();
      });
    },
    { signal },
  );
  compact.onchange = sync;
  document.addEventListener(
    "pointerdown",
    ({ target }) => {
      if (
        compact.matches &&
        state.open &&
        !(target as Element).closest<HTMLElement>(".notes-slot,button.quiet")
      )
        hideAll();
    },
    { signal },
  );
  document
    .querySelector(".map")!
    .addEventListener("focusin", () => preview(), { signal });

  return {
    destroy() {
      preview();
      panel.onpointermove = panel.onpointerover = panel.onpointerleave = null;
      lifecycle.abort();
      compact.onchange = null;
    },
    hideAll,
    show,
    dismiss,
    reveal(id: string) {
      if (compact.matches && state.open) {
        hideAll();
        document.getElementById("node-" + id)?.focus({ preventScroll: true });
      }
    },
    escape(detailHidden: boolean) {
      const focused =
        panel.contains(document.activeElement) ||
        toggle === document.activeElement;
      if (!state.open || (!focused && !compact.matches && !detailHidden))
        return false;
      dismiss();
      return true;
    },
  };
}
