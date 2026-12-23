import { records, updates } from "./session.js";

export function installDrawers(
  chip,
  source = records,
  history = updates,
  onLogVisibility,
) {
  const $ = (id) => document.getElementById(id);
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  const panel = $("notes"),
    toggle = $("notes-toggle"),
    close = $("notes-close");
  const compact = matchMedia("(max-width: 959px)");
  const tabs = [$("log-tab"), $("nodes-tab")].filter(Boolean);
  function activate(tab) {
    preview();
    for (const item of tabs) {
      const selected = item === tab;
      item.setAttribute("aria-selected", selected);
      item.tabIndex = selected ? 0 : -1;
      $(item.getAttribute("aria-controls")).hidden = !selected;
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
  const members = new WeakMap();
  let highlighted;
  function preview(target) {
    if (highlighted === target) return;
    highlighted = target;
    for (const last of document.querySelectorAll(".point.preview"))
      last.classList.remove("preview");
    if (members.has(target)) {
      for (const id of members.get(target))
        $("node-" + id)?.classList.add("preview");
    } else if (target?.matches("summary[data-kind]")) {
      for (const item of target.parentElement.querySelectorAll(".case-match"))
        $("node-" + item.dataset.node)?.classList.add("preview");
    } else if (target)
      $("node-" + target.dataset.node)?.classList.add("preview");
  }
  function sync() {
    const covered = compact.matches && !panel.hidden;
    document.querySelector(".left").inert = covered;
    if (covered) close.focus({ preventScroll: true });
  }
  function show(open) {
    panel.hidden = panel.inert = !open;
    toggle.setAttribute("aria-expanded", open);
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
  toggle.onclick = () => show(panel.hidden);
  close.onclick = dismiss;
  panel.onpointermove = panel.onpointerover = ({ target }) =>
    preview(
      target.closest(".chip,[data-kind]") ||
        target.closest(".entry")?.querySelector(".chip"),
    );
  panel.onpointerleave = () =>
    preview(panel.querySelector(".chip:focus-visible,h4:focus-visible"));
  panel.addEventListener(
    "focusin",
    ({ target }) => preview(target.closest(".chip,[data-kind]")),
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
        !target.closest(".notes-slot,button.quiet")
      )
        hideAll();
    },
    { signal },
  );
  document
    .querySelector(".map")
    .addEventListener("focusin", () => preview(), { signal });
  for (const { text, refs } of history) {
    const line = document.createElement("p");
    line.className = "entry";
    const links = document.createElement("span");
    links.append(...refs.map(chip));
    line.append(text, links);
    $("conversation").append(line);
  }
  let active;
  function index(records) {
    const list = $("node-index");
    const ids = Object.keys(records);
    const label = (id) =>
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
          indexStatus ? title + " · " + indexStatus : title,
        );
        button.setAttribute("aria-pressed", id === active);
        list.append(button);
      }
    }
  }
  if ($("node-index")) index(source);
  return {
    destroy() {
      hideAll();
      lifecycle.abort();
      compact.onchange = null;
    },
    index,
    hideAll,
    reveal(id) {
      if (compact.matches && !panel.hidden) {
        hideAll();
        $("node-" + id)?.focus({ preventScroll: true });
      }
    },
    select(id) {
      active = id;
      for (const button of panel.querySelectorAll(".chip"))
        button.setAttribute("aria-pressed", button.dataset.node === id);
    },
    escape(detailHidden) {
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
