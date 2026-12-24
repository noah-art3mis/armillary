import { element as $ } from "../web/elements.ts";

// The preview never selects a node or steals focus from the workbench.
export function nodePreview(detail: HTMLElement, render: (id: string) => void) {
  let timer: ReturnType<typeof setTimeout>;
  function clear() {
    clearTimeout(timer);
    if (!detail.inert) return;
    detail.hidden = true;
    detail.inert = false;
    delete detail.dataset.above;
  }
  function bind(records: object) {
    for (const id of Object.keys(records)) {
      const node = $("node-" + id);
      node.onpointerenter = (e) => {
        if (
          e.pointerType === "touch" ||
          e.buttons ||
          !detail.hidden ||
          document.querySelector("#skip:not([hidden]),:modal")
        )
          return;
        timer = setTimeout(() => {
          if (
            !node.isConnected ||
            !detail.hidden ||
            document.querySelector(":modal")
          )
            return;
          detail.inert = true;
          detail.dataset.above = String(node.dataset.below === "false");
          render(id);
        }, 550);
      };
      node.onpointerleave = clear;
      node.addEventListener("pointerdown", clear);
    }
  }
  return { clear, bind };
}

export function hidePreview() {
  $("citation-preview").hidePopover();
}

// The renderer supplies content and its top-layer host. Graph cards share
// positioning, touch handling and pointer transfer with report citations.
export function bindPopover(
  b: HTMLElement,
  render: (body: HTMLDivElement) => HTMLElement | null | undefined,
  result?: { url?: string },
) {
  const card = b.classList.contains("point");
  const show = () => {
    if (card && (!$("detail").hidden || document.querySelector(":modal")))
      return;
    const body = document.createElement("div");
    body.className = "token-inspector";
    const host = render(body);
    if (!host) return;
    const pop = $("citation-preview");
    if (pop.parentNode !== host) host.append(pop);
    pop.replaceChildren(body);
    const r = b.getBoundingClientRect();
    const area = card ? b.closest(".canvas") : null;
    const topEdge = Math.max(
      0,
      area?.querySelector(".graph-controls")?.getBoundingClientRect().bottom ??
        area?.getBoundingClientRect().top ??
        0,
      area?.closest("main")!.querySelector("header")?.getBoundingClientRect()
        .bottom ?? 0,
    );
    const bottomEdge = Math.min(
      innerHeight,
      area
        ?.querySelector(".minimap-slot,.method-camera")
        ?.getBoundingClientRect().top ?? innerHeight,
    );
    const above = r.top - topEdge > bottomEdge - r.bottom;
    pop.style.maxHeight =
      "min(480px,53dvh," +
      Math.max(0, (above ? r.top - topEdge : bottomEdge - r.bottom) - 16) +
      "px)";
    pop.showPopover();
    pop.scrollTop = 0;
    if (result)
      Array.from(body.querySelectorAll<HTMLAnchorElement>(":scope > a"))
        .find((a) => a.href === result.url)
        ?.scrollIntoView({ block: "nearest" });
    pop.style.left =
      Math.max(
        8,
        Math.min(
          r.left + r.width / 2 - pop.offsetWidth / 2,
          innerWidth - pop.offsetWidth - 8,
        ),
      ) + "px";
    pop.style.top =
      Math.max(
        8,
        above ? Math.ceil(r.top) - pop.offsetHeight : Math.floor(r.bottom),
      ) + "px";
    body.addEventListener("focusout", (e) => {
      const next = e.relatedTarget as Node | null;
      if (!pop.contains(next) && !b.contains(next)) hidePreview();
    });
    pop.onpointerleave = (e) => {
      if (!b.contains(e.relatedTarget as Node | null)) hidePreview();
    };
  };
  // Closing an inspector can uncover a card beneath a stationary pointer.
  b.addEventListener(card ? "pointermove" : "pointerenter", (e) => {
    if (
      !e.buttons &&
      e.pointerType !== "touch" &&
      !(card && $("citation-preview").matches(":popover-open"))
    )
      show();
  });
  if (!card) b.onfocus = show;
  b.onblur = b.onpointerleave = (e: FocusEvent | PointerEvent) => {
    if (!$("citation-preview").contains(e.relatedTarget as Node | null))
      hidePreview();
  };
  if (card) {
    b.addEventListener("pointermove", (event) => {
      if (event.buttons) hidePreview();
    });
  } else {
    b.addEventListener("pointerdown", hidePreview);
    b.addEventListener("click", hidePreview);
  }
}
