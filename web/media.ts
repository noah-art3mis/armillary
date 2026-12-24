import type { Translate } from "./panel-search.ts";
import type { Region } from "../domain/events.ts";
import type { InspectorItem } from "./inspector.ts";
import { node as element } from "./elements.ts";
import { highlightedPassage } from "./excerpt.ts";

type Correct = ((text: string) => void) | undefined;

function regionCard(region: Region, onCorrect: Correct, t: Translate) {
  const card = element("details", "");
  card.open = true;
  card.append(element("summary", region.location));
  const fields = element("dl", "");
  for (const [label, value] of [
    ["Transcription", region.text],
    ["Observation", region.description],
    ["Uncertainty", region.uncertainty],
  ]) {
    if (value) fields.append(element("dt", t(label)), element("dd", value));
  }
  card.append(fields);
  if (onCorrect) {
    const correct = element("button", t("Correct this reading"));
    correct.className = "control compact";
    correct.type = "button";
    correct.onclick = () =>
      onCorrect(t("In the image") + " (" + region.location + "), ");
    card.append(correct);
  }
  return card;
}

export function renderMedia(
  container: HTMLElement,
  event: InspectorItem,
  onCorrect: Correct,
  t: Translate = (key) => key,
) {
  const section = element("section", "");
  section.className = "media-inspector";
  if (event.pageText && event.quote) {
    const page = highlightedPassage(event.pageText, event.quote);
    if (!page) return false;
    section.append(element("strong", event.locator), page);
  } else if (event.mime === "application/pdf" && event.pages?.length) {
    event.pages.forEach((text, i) => {
      const page = element("details", "");
      page.append(
        element("summary", t("Page") + " " + (i + 1)),
        element("p", text || t("No extracted text.")),
      );
      section.append(page);
    });
  } else if (
    /^image\/(png|jpeg|webp|gif)$/.test(event.mime ?? "") &&
    (event.regions?.length || event.original)
  ) {
    if (
      event.original &&
      /^\/api\/cases\/[a-f0-9-]+\/original\/[\w-]+$/.test(event.original)
    ) {
      const image = element("img", "");
      image.alt = event.title || t("Saved image");
      image.onerror = () =>
        image.replaceWith(element("p", t("Saved image unavailable.")));
      image.src = event.original;
      section.append(image);
    }
    for (const region of event.regions ?? [])
      section.append(regionCard(region, onCorrect, t));
    if (!event.regions?.length && event.detail)
      section.append(element("p", event.detail));
  } else return false;
  container.append(section);
  return true;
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
