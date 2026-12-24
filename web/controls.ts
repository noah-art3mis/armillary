import { element as $ } from "./elements.ts";
import { icon } from "./icons.ts";

export function installControls() {
  for (const [id, type] of [
    ["begin", "instruction"],
    ["replay", "play"],
    ["open-investigation", "search"],
    ["open-evidence", "evidence"],
    ["view-knowledge", "knowledge"],
    ["context-toggle", "time"],
    ["pick-time", "calendar"],
    ["attach", "attach"],
    ["provider", "provider"],
    ["search-provider", "search"],
    ["language-field", "language"],
    ["show-tokens", "tokens"],
    ["hosted-sample", "shuffle"],
    ["browse-averitec", "advanced"],
    ["benchmark-shuffle", "shuffle"],
    ["settings-toggle", "settings"],
    ["funding-button", "settings"],
    ["save", "save"],
    ["export-all", "download"],
    ["import-case", "open"],
    ["use-keys", "settings"],
    ["advanced-label", "advanced"],
    ["download", "download"],
    ["copy-link", "connect"],
    ["copy-report", "copy"],
  ])
    $(id).insertAdjacentHTML("afterbegin", icon(type));

  for (const field of document.querySelectorAll(
    "#home button:not(.text-action),#home input:not([type=file]),#home select,#budget-sheet input,#budget-sheet button,#report .report-actions button",
  ))
    field.classList.add("control");
  for (const control of document.querySelectorAll(
    "#method-toggle,.toolbar button,#compose button,#activity,#connections,#expand",
  ))
    control.classList.add("control", "compact");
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
  const layoutRow = toolbar.querySelector(".control-row")!;
  const viewRow = document.createElement("div");
  viewRow.className = layoutRow.className = "control-row graph-pair";
  layoutRow.after(viewRow);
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
  return viewRow;
}
