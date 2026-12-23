// Pins belong to a case and, for report citations, to the open report.
export function pinnedCards({ button, t, byId, render }) {
  const cards = new Map();
  function remove(card) {
    cards.delete(card);
    card.remove();
  }
  function place(card, x, y) {
    card.style.left =
      Math.max(0, Math.min(x, innerWidth - card.offsetWidth)) + "px";
    card.style.top =
      Math.max(0, Math.min(y, innerHeight - card.offsetHeight)) + "px";
  }
  function fit(card) {
    const box = card.getBoundingClientRect();
    place(card, box.left, box.top);
  }
  window.addEventListener("resize", () =>
    cards.forEach((_, card) => fit(card)),
  );
  function add(id, preview) {
    const host = preview.closest("#report, #workbench");
    const initial = preview.getBoundingClientRect();
    const card = document.createElement("section");
    card.className = "pinned-card";
    card.popover = "manual";
    const bar = document.createElement("div");
    bar.className = "pin-bar";
    const move = button("", () => {});
    move.dataset.move = "";
    move.setAttribute("aria-label", t("Move card"));
    move.title = t("Move card");
    const close = button("", () => remove(card));
    close.className = "close";
    close.setAttribute("aria-label", t("Close"));
    bar.append(move, close);
    const body = document.createElement("div");
    body.className = "token-inspector";
    function update() {
      const item = byId(id);
      if (!item) return remove(card);
      const offset = card.scrollTop;
      const pages = () => [
        ...body.querySelectorAll(".media-inspector details"),
      ];
      const previous = pages();
      const focused = previous.findIndex((p) =>
        p.contains(document.activeElement),
      );
      render(body, item);
      pages().forEach((page, i) => {
        if (previous[i]) page.open = previous[i].open;
        if (i === focused)
          page.querySelector("summary").focus({ preventScroll: true });
      });
      const heading = body.querySelector("small");
      move.textContent = "⠿ " + heading.textContent;
      heading.remove();
      card.setAttribute("aria-label", body.querySelector("h3").textContent);
      card.scrollTop = offset;
      fit(card);
    }
    card.append(bar, body);
    host.append(card);
    cards.set(card, update);
    card.showPopover();
    update();
    place(card, initial.left, initial.top);
    card.scrollTop = preview.scrollTop;
    move.focus({ preventScroll: true });
    let drag;
    move.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      const box = card.getBoundingClientRect();
      drag = { x: e.clientX - box.left, y: e.clientY - box.top };
      move.setPointerCapture(e.pointerId);
    };
    move.onpointermove = (e) => {
      if (drag && move.hasPointerCapture(e.pointerId))
        place(card, e.clientX - drag.x, e.clientY - drag.y);
    };
    move.onlostpointercapture = () => {
      drag = null;
    };
    move.onkeydown = (e) => {
      const direction = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowDown: [0, 1],
        ArrowUp: [0, -1],
      }[e.key];
      if (!direction) return;
      e.preventDefault();
      const box = card.getBoundingClientRect();
      place(
        card,
        box.left + direction[0] * move.offsetHeight,
        box.top + direction[1] * move.offsetHeight,
      );
    };
    card.onkeydown = (e) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      remove(card);
    };
  }
  return {
    add,
    refresh() {
      cards.forEach((update) => update());
    },
    clear(host) {
      for (const card of cards.keys())
        if (!host || card.parentNode === host) remove(card);
    },
  };
}
