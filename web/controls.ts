import { element as $ } from "./elements.ts";

export function installControls() {
  for (const [field, submit] of [
    ["claim", "begin"],
    ["message", "send"],
  ]) {
    $(field).addEventListener("keydown", (event) => {
      if (
        event.key !== "Enter" ||
        event.shiftKey ||
        event.isComposing ||
        event.defaultPrevented
      )
        return;
      event.preventDefault();
      if (!event.repeat && !$<HTMLButtonElement>(submit).disabled)
        $(submit).click();
    });
  }
}

export function graphTools() {
  const toolbar = document.querySelector<HTMLElement>(
    "#example .graph-controls",
  )!;
  // Use the free space beside the tools only when the complete group fits.
  const notesSlot = $("notes").closest<HTMLElement>(".notes-slot")!;
  const alignTools = new ResizeObserver(() => {
    const inset = parseFloat(getComputedStyle(toolbar).paddingLeft);
    const status = $("status");
    const spare =
      (toolbar.parentElement!.clientWidth - toolbar.offsetWidth) / 2;
    const left =
      status.parentElement === $("case-summary")
        ? status.offsetWidth + inset
        : 0;
    const right = $("notes").hidden ? 0 : notesSlot.offsetWidth + inset;
    const shift = Math.max(0, right - spare);
    const beside = spare - shift >= left;
    toolbar.style.setProperty("--shift", (beside ? -shift : 0) + "px");
    $("example").toggleAttribute("data-side-log", beside && right > 0);
    $("example").toggleAttribute(
      "data-side-verdict",
      spare >= left && toolbar.offsetHeight >= status.offsetHeight,
    );
  });
  for (const item of [toolbar, toolbar.parentElement!, $("status"), $("notes")])
    alignTools.observe(item);
}
