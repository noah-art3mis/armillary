import { element as $ } from "../web/elements.ts";

// The preview never selects a node or steals focus from the workbench.
export function nodePreview(
  state: { inspecting(): boolean; previewing(): boolean; display(): void },
  render: (id: string, above: boolean) => void,
) {
  let timer: ReturnType<typeof setTimeout>;
  function clear() {
    clearTimeout(timer);
    if (state.previewing()) state.display();
  }
  function bind(records: object) {
    for (const id of Object.keys(records)) {
      const node = $("node-" + id);
      node.onpointerenter = (e) => {
        if (
          e.pointerType === "touch" ||
          e.buttons ||
          state.inspecting() ||
          document.querySelector("#skip:not([hidden]),:modal")
        )
          return;
        timer = setTimeout(() => {
          if (
            !node.isConnected ||
            state.inspecting() ||
            document.querySelector(":modal")
          )
            return;
          render(id, node.dataset.below === "false");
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

// The renderer signals when its content is ready to measure. Graph cards share
// positioning, touch handling and pointer transfer with report citations.
export function bindPopover(
  b: HTMLElement,
  render: () => boolean | undefined,
  result?: { url?: string },
) {
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  const card = b.classList.contains("point");
  const show = () => {
    if (card && document.querySelector(":modal")) return;
    const pop = $("citation-preview");
    const body = pop.querySelector<HTMLDivElement>(
      ":scope > .token-inspector",
    )!;
    if (!render()) return;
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
    pop.onpointerleave = (e) => {
      if (!b.contains(e.relatedTarget as Node | null)) hidePreview();
    };
  };
  // Closing an inspector can uncover a card beneath a stationary pointer.
  b.addEventListener(
    card ? "pointermove" : "pointerenter",
    (e) => {
      if (
        !e.buttons &&
        e.pointerType !== "touch" &&
        !(card && $("citation-preview").matches(":popover-open"))
      )
        show();
    },
    { signal },
  );
  if (!card) b.addEventListener("focus", show, { signal });
  const leave = (e: FocusEvent | PointerEvent) => {
    if (!$("citation-preview").contains(e.relatedTarget as Node | null))
      hidePreview();
  };
  b.addEventListener("blur", leave, { signal });
  b.addEventListener("pointerleave", leave, { signal });
  if (card) {
    b.addEventListener(
      "pointermove",
      (event) => {
        if (event.buttons) hidePreview();
      },
      { signal },
    );
  } else {
    b.addEventListener("pointerdown", hidePreview, { signal });
  }
  return () => lifecycle.abort();
}
