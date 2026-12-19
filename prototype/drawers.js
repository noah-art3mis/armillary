import { records, updates } from "./session.js";

export function installDrawers(chip, source = records, history = updates) {
  const $ = (id) => document.getElementById(id);
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  const panels = [$("notes"), $("nodes")];
  const compact = matchMedia("(max-width: 959px)");
  const single = matchMedia("(max-width: 1279px)");
  const toggle = (panel) => $(panel.id + "-toggle");
  const close = (panel) => $(panel.id + "-close");
  const current = () => panels.find((panel) => !panel.hidden);
  function preview(button) {
    const last = document.querySelector(".point.preview");
    const next = button && $("node-" + button.dataset.node);
    if (last === next) return;
    last?.classList.remove("preview");
    next?.classList.add("preview");
  }
  function sync() {
    const open = current();
    const covered = compact.matches && !!open;
    document.querySelector(".left").inert = covered;
    if (covered) close(open).focus({ preventScroll: true });
  }
  function show(panel, open) {
    panel.hidden = panel.inert = !open;
    toggle(panel).setAttribute("aria-expanded", open);
    if (!open) preview();
  }
  function dismiss(panel) {
    show(panel, false);
    sync();
    toggle(panel).focus();
  }
  function hideAll() {
    for (const panel of panels) show(panel, false);
    sync();
  }
  for (const panel of panels) {
    toggle(panel).onclick = () => {
      const open = panel.hidden;
      if (single.matches) hideAll();
      show(panel, open);
      sync();
    };
    close(panel).onclick = () => dismiss(panel);
    panel.onpointermove = panel.onpointerover = ({ target }) =>
      preview(
        target.closest(".chip") ||
          target.closest(".entry")?.querySelector(".chip"),
      );
    panel.onpointerleave = () =>
      preview(panel.querySelector(".chip:focus-visible"));
    panel.addEventListener(
      "focusin",
      ({ target }) => preview(target.closest(".chip")),
      { signal },
    );
    panel.addEventListener("focusout", () => preview(), { signal });
  }
  single.onchange = () => {
    if (single.matches && panels.every((p) => !p.hidden))
      show(
        panels.find((p) => !p.contains(document.activeElement)),
        false,
      );
    sync();
  };
  compact.onchange = sync;
  document.addEventListener(
    "pointerdown",
    ({ target }) => {
      if (
        compact.matches &&
        current() &&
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
  function index(records) {
    $("node-index").replaceChildren();
    const groups = Map.groupBy(Object.keys(records), (id) => records[id].kind);
    for (const [kind, ids] of groups) {
      const heading = document.createElement("h4");
      heading.textContent = kind;
      $("node-index").append(heading);
      for (const id of ids) {
        const button = chip(id);
        const code = document.createElement("code");
        code.textContent = records[id].code;
        button.replaceChildren(code, records[id].summary ?? records[id].detail);
        $("node-index").append(button);
      }
    }
  }
  index(source);
  return {
    destroy() {
      hideAll();
      lifecycle.abort();
      single.onchange = compact.onchange = null;
    },
    index,
    hideAll,
    reveal(id) {
      if (compact.matches && current()) {
        hideAll();
        $("node-" + id).focus({ preventScroll: true });
      }
    },
    select(id) {
      for (const panel of panels)
        for (const button of panel.querySelectorAll(".chip"))
          button.setAttribute("aria-pressed", button.dataset.node === id);
    },
    escape(detailHidden) {
      const focused = panels.find(
        (p) =>
          p.contains(document.activeElement) ||
          toggle(p) === document.activeElement,
      );
      const panel = focused ?? current();
      if (
        !panel ||
        panel.hidden ||
        (!focused && !compact.matches && !detailHidden)
      )
        return false;
      dismiss(panel);
      return true;
    },
  };
}
