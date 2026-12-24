import { hidePreview } from "../prototype/preview.ts";
import { workspaceDetail } from "../ui/graph-state.svelte.ts";

export function reportDialog(
  report: HTMLDialogElement,
  {
    select,
    clearPins,
  }: {
    select: (id: string | null | undefined) => void;
    clearPins: (report: HTMLDialogElement) => void;
  },
) {
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  // Native dialogs and the menu above the sheet own Escape, including the source reader.
  window.addEventListener(
    "keydown",
    (event) => {
      if (
        event.key === "Escape" &&
        document.querySelector("dialog:modal:not(#report),#menu:popover-open")
      )
        event.stopPropagation();
    },
    { capture: true, signal },
  );
  const panel = workspaceDetail(),
    panelHome = panel.parentNode!;
  let returnChip: HTMLButtonElement | undefined;
  function closeReference() {
    if (!report.contains(panel)) return;
    panel.removeAttribute("popover");
    panelHome.append(panel);
    select(null);
    if (report.open) returnChip?.focus({ preventScroll: true });
    hidePreview();
    returnChip = undefined;
  }
  report.addEventListener(
    "close",
    () => {
      hidePreview();
      clearPins(report);
      closeReference();
    },
    { signal },
  );
  report.addEventListener(
    "cancel",
    (event) => {
      if (!report.contains(panel)) return;
      event.preventDefault();
      closeReference();
    },
    { signal },
  );
  function openReference(b: HTMLButtonElement) {
    if (report.contains(b)) returnChip = b;

    if (!report.contains(panel)) {
      panel.popover = "manual";
      report.append(panel);
    }
    if (!panel.matches(":popover-open")) panel.showPopover();
  }

  return {
    openReference,
    closeReference,
    report,
    panel,
    destroy() {
      lifecycle.abort();
      clearPins(report);
      // Restore nodes borrowed by the native top layer before binding a replacement dialog.
      const preview = report.querySelector("#citation-preview");
      if (preview) document.getElementById("workbench")!.append(preview);
      if (report.contains(panel) && panelHome.isConnected) {
        panel.removeAttribute("popover");
        panelHome.append(panel);
      }
    },
  };
}
