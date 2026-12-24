import { workspace } from "./workspace.svelte.ts";
import { element as $ } from "./elements.ts";

export function graphTools() {
  const toolbar = document.querySelector<HTMLElement>(
    "#example .graph-controls",
  )!;
  // Use the free space beside the tools only when the complete group fits.
  const notesSlot = $("notes").closest<HTMLElement>(".notes-slot")!;
  let frame: number | undefined;
  function align() {
    frame = undefined;
    const inset = parseFloat(getComputedStyle(toolbar).paddingLeft);
    const status = $("status");
    const spare =
      (toolbar.parentElement!.clientWidth - toolbar.offsetWidth) / 2;
    const left =
      status.parentElement === $("case-summary")
        ? status.offsetWidth + inset
        : 0;
    const right = !workspace.notesOpen ? 0 : notesSlot.offsetWidth + inset;
    const shift = Math.max(0, right - spare);
    const beside = spare - shift >= left;
    toolbar.style.setProperty("--shift", (beside ? -shift : 0) + "px");
    $("example").toggleAttribute("data-side-log", beside && right > 0);
    $("example").toggleAttribute(
      "data-side-verdict",
      spare >= left && toolbar.offsetHeight >= status.offsetHeight,
    );
  }
  // Moving the log changes the observed geometry. Write after observer delivery.
  const alignTools = new ResizeObserver(() => {
    if (frame === undefined) frame = requestAnimationFrame(align);
  });
  for (const item of [toolbar, toolbar.parentElement!, $("status"), $("notes")])
    alignTools.observe(item);
  return () => {
    alignTools.disconnect();
    if (frame !== undefined) cancelAnimationFrame(frame);
  };
}
