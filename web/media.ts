import type { InspectorItem } from "./inspector.ts";
import { excerpt } from "./excerpt.ts";

export function mediaFor(event: InspectorItem) {
  if (event.pageText && event.quote) {
    const context = excerpt(event.pageText, event.quote);
    return context ? ({ kind: "passage", context } as const) : undefined;
  }
  if (event.mime === "application/pdf" && event.pages?.length)
    return { kind: "pdf", pages: event.pages } as const;
  if (
    /^image\/(png|jpeg|webp|gif)$/.test(event.mime ?? "") &&
    (event.regions?.length || event.original)
  ) {
    const image =
      event.original &&
      /^\/api\/cases\/[a-f0-9-]+\/original\/[\w-]+$/.test(event.original)
        ? event.original
        : undefined;
    return { kind: "image", image } as const;
  }
}
export function preserveMedia(body: HTMLElement) {
  const pages = () => [
    ...body.querySelectorAll<HTMLDetailsElement>(".media-inspector details"),
  ];
  const previous = pages();
  const focused = previous.findIndex((p) => p.contains(document.activeElement));
  return () => {
    pages().forEach((page, i) => {
      if (previous[i]) page.open = previous[i].open;
      if (i === focused)
        page.querySelector("summary")!.focus({ preventScroll: true });
    });
  };
}
