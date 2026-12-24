import { element as $ } from "../web/elements.ts";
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
    for (const last of document.querySelectorAll(".point.preview"))
      last.classList.remove("preview");
    if (target && state.members?.has(target)) {
      for (const id of state.members.get(target)!)
        document.getElementById("node-" + id)?.classList.add("preview");
    } else if (target?.matches("summary[data-kind]")) {
      for (const item of target.parentElement!.querySelectorAll<HTMLElement>(
        ".case-match",
      ))
        document
          .getElementById("node-" + item.dataset.node)
          ?.classList.add("preview");
    } else if (target)
      document
        .getElementById("node-" + target.dataset.node)
        ?.classList.add("preview");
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
  panel.addEventListener("focusout", () => preview(), { signal });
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
      hideAll();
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
