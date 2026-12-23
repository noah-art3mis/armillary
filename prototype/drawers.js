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
  const panels = [$("notes"), $("nodes")].filter(Boolean);
  const compact = matchMedia("(max-width: 959px)");
  const single = matchMedia("(max-width: 1279px)");
  const toggle = (panel) => $(panel.id + "-toggle");
  const close = (panel) => $(panel.id + "-close");
  const current = () => panels.find((panel) => !panel.hidden);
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
    const open = current();
    const covered = compact.matches && !!open;
    document.querySelector(".left").inert = covered;
    if (covered) close(open).focus({ preventScroll: true });
  }
  function show(panel, open) {
    if (panel.hidden === !open) return;
    panel.hidden = panel.inert = !open;
    if (panel.id === "notes") onLogVisibility?.();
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
  }
  single.onchange = () => {
    if (panels.length > 1 && single.matches && panels.every((p) => !p.hidden))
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
  let ordered = false,
    active;
  const order = [...new Set(history.flatMap((step) => step.refs))];
  function index(records) {
    source = records;
    const list = $("node-index");
    const ids = Object.keys(records);
    const label = (id) => records[id].kindName ?? records[id].kind;
    const groups = ordered
      ? new Map([[null, order.length ? order : ids]])
      : Map.groupBy(ids, label);
    list.replaceChildren();
    for (const [kind, items] of groups) {
      if (kind) {
        const heading = document.createElement("h4");
        heading.dataset.kind = records[items[0]].kind;
        members.set(heading, items);
        heading.textContent = kind;
        heading.tabIndex = 0;
        list.append(heading);
      }
      for (const [i, id] of items.entries()) {
        const button = chip(id);
        const code = document.createElement("code");
        code.textContent =
          ordered && order.length
            ? String(i + 1).padStart(2, "0")
            : records[id].code;
        button.replaceChildren(code, records[id].summary ?? records[id].detail);
        button.setAttribute("aria-pressed", id === active);
        list.append(button);
      }
    }
  }
  if ($("nodes")) {
    for (const key of ["type", "path"]) {
      $("order-" + key).onclick = () => {
        if (ordered === (key === "path")) return;
        const list = $("node-index");
        const measure = () =>
          Array.from(list.querySelectorAll(".chip"), (button) => [
            button,
            button.getBoundingClientRect().top,
          ]);
        const motion = !matchMedia("(prefers-reduced-motion: reduce)").matches;
        const before = motion
          ? new Map(measure().map(([button, y]) => [button.dataset.node, y]))
          : null;
        ordered = key === "path";
        $("order-type").setAttribute("aria-pressed", !ordered);
        $("order-path").setAttribute("aria-pressed", ordered);
        preview();
        index(source);
        const selected = list.querySelector('[aria-pressed="true"]');
        if (selected) selected.scrollIntoView({ block: "nearest" });
        else list.scrollTop = 0;
        if (motion)
          for (const [button, y] of measure()) {
            const dy = before.get(button.dataset.node) - y;
            if (dy)
              button.animate(
                [
                  { transform: "translateY(" + dy + "px)" },
                  { transform: "translateY(0)" },
                ],
                {
                  id: "reorder",
                  duration: 360,
                  easing: "cubic-bezier(.22,1,.36,1)",
                },
              );
          }
      };
    }
    index(source);
  }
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
        $("node-" + id)?.focus({ preventScroll: true });
      }
    },
    select(id) {
      active = id;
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
