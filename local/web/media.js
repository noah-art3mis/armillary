function element(tag, text) {
  const item = document.createElement(tag);
  item.textContent = text;
  return item;
}

function regionCard(region, onCorrect) {
  const card = element("details", "");
  card.open = true;
  card.append(element("summary", region.location));
  const fields = element("dl", "");
  for (const [label, value] of [
    ["Transcription", region.text],
    ["Observation", region.description],
    ["Uncertainty", region.uncertainty],
  ]) {
    if (value) fields.append(element("dt", label), element("dd", value));
  }
  card.append(fields);
  if (onCorrect) {
    const correct = element("button", "Correct this reading");
    correct.className = "control compact";
    correct.type = "button";
    correct.onclick = () =>
      onCorrect("In the image (" + region.location + "), ");
    card.append(correct);
  }
  return card;
}

export function renderMedia(container, event, onCorrect) {
  const section = element("section", "");
  section.className = "media-inspector";
  if (event.pageText && event.quote) {
    const at = event.pageText.indexOf(event.quote);
    if (at < 0) return false;
    const page = element("p", event.pageText.slice(0, at));
    page.append(
      element("mark", event.quote),
      event.pageText.slice(at + event.quote.length),
    );
    section.append(element("strong", event.locator), page);
  } else if (event.mime === "application/pdf" && event.pages?.length) {
    event.pages.forEach((text, i) => {
      const page = element("details", "");
      page.append(
        element("summary", "Page " + (i + 1)),
        element("p", text || "No extracted text."),
      );
      section.append(page);
    });
  } else if (
    /^image\/(png|jpeg|webp|gif)$/.test(event.mime) &&
    /^\/api\/cases\/[a-f0-9-]+\/original\/[\w-]+$/.test(event.original)
  ) {
    const image = element("img", "");
    image.alt = event.title || "Saved image";
    image.onerror = () =>
      image.replaceWith(element("p", "Saved image unavailable."));
    image.src = event.original;
    section.append(image);
    for (const region of event.regions ?? [])
      section.append(regionCard(region, onCorrect));
    if (!event.regions?.length && event.detail)
      section.append(element("p", event.detail));
  } else return false;
  container.append(section);
  return true;
}
