import { element as $ } from "../web/elements.ts";
import type { Card } from "./graph.ts";
import { records, updates } from "./session.ts";

type Index = Record<
  string,
  Card & { groupName?: string; group?: string; indexStatus?: string }
>;

export function installDrawers(
  chip: (id: string) => HTMLElement,
  source: Index = records,
  history = updates,
  onLogVisibility?: () => void,
) {
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  const panel = $("notes"),
    toggle = $("notes-toggle"),
    close = $("notes-close");
  const compact = matchMedia("(max-width: 959px)");
  const tabs = [
    document.getElementById("log-tab"),
    document.getElementById("nodes-tab"),
  ].filter((tab) => tab !== null);
  function activate(tab: HTMLElement) {
    preview();
    for (const item of tabs) {
      const selected = item === tab;
      item.setAttribute("aria-selected", String(selected));
      item.tabIndex = selected ? 0 : -1;
      $(item.getAttribute("aria-controls")!).hidden = !selected;
    }
  }
  for (const tab of tabs) {
    tab.onclick = () => activate(tab);
    tab.onkeydown = (event) => {
      const next = {
        Home: tabs[0],
        End: tabs[1],
        ArrowLeft: tabs[1 - tabs.indexOf(tab)],
        ArrowRight: tabs[1 - tabs.indexOf(tab)],
      }[event.key];
      if (!next) return;
      event.preventDefault();
      activate(next);
      next.focus();
    };
  }
  const members = new WeakMap<HTMLElement, string[]>();
  let highlighted: HTMLElement | null | undefined;
  function preview(target?: HTMLElement | null) {
    if (highlighted === target) return;
    highlighted = target;
    for (const last of document.querySelectorAll(".point.preview"))
      last.classList.remove("preview");
    if (target && members.has(target)) {
      for (const id of members.get(target)!)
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
    const covered = compact.matches && !panel.hidden;
    document.querySelector<HTMLElement>(".left")!.inert = covered;
    if (covered) close.focus({ preventScroll: true });
  }
  function show(open: boolean) {
    panel.hidden = panel.inert = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (!open) activate(tabs[0]);
    onLogVisibility?.();
    sync();
  }
  function dismiss() {
    show(false);
    toggle.focus();
  }
  function hideAll() {
    show(false);
  }
  toggle.onclick = () => show(!!panel.hidden);
  close.onclick = dismiss;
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
        !panel.hidden &&
        !(target as Element).closest<HTMLElement>(".notes-slot,button.quiet")
      )
        hideAll();
    },
    { signal },
  );
  document
    .querySelector(".map")!
    .addEventListener("focusin", () => preview(), { signal });
  for (const { text, refs } of history) {
    const line = document.createElement("p");
    line.className = "entry";
    const links = document.createElement("span");
    links.append(...refs.map(chip));
    line.append(text, links);
    $("conversation").append(line);
  }
  let active: string | undefined | null;
  function index(records: Index) {
    const list = $("node-index");
    const ids = Object.keys(records);
    const label = (id: string) =>
      records[id].groupName ?? records[id].kindName ?? records[id].kind;
    const groups = Map.groupBy(ids, label);
    list.replaceChildren();
    for (const [kind, items] of groups) {
      const heading = document.createElement("h4");
      heading.dataset.kind = records[items[0]].kind;
      members.set(heading, items);
      heading.textContent =
        records[items[0]].group === "Leads"
          ? kind + " (" + items.length + ")"
          : kind;
      heading.tabIndex = 0;
      list.append(heading);
      for (const id of items) {
        const button = chip(id);
        const code = document.createElement("code");
        code.textContent = records[id].code;
        const { summary, detail, indexStatus } = records[id];
        const title = summary ?? detail;
        button.replaceChildren(
          code,
          indexStatus ? title + " · " + indexStatus : title!,
        );
        button.setAttribute("aria-pressed", String(id === active));
        list.append(button);
      }
    }
  }
  if (document.getElementById("node-index")) index(source);
  return {
    destroy() {
      hideAll();
      lifecycle.abort();
      compact.onchange = null;
    },
    index,
    hideAll,
    reveal(id: string) {
      if (compact.matches && !panel.hidden) {
        hideAll();
        document.getElementById("node-" + id)?.focus({ preventScroll: true });
      }
    },
    select(id?: string | null) {
      active = id;
      for (const button of panel.querySelectorAll<HTMLElement>(".chip"))
        button.setAttribute("aria-pressed", String(button.dataset.node === id));
    },
    escape(detailHidden: HTMLElement["hidden"]) {
      const focused =
        panel.contains(document.activeElement) ||
        toggle === document.activeElement;
      if (panel.hidden || (!focused && !compact.matches && !detailHidden))
        return false;
      dismiss();
      return true;
    },
  };
}
