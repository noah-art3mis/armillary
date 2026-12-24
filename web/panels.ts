import { hidePreview } from "../prototype/preview.ts";
import { mount } from "svelte";
import InvestigationSheet from "./InvestigationSheet.svelte";

const element = (id: string) => document.getElementById(id)!;

export function investigationSheet(inspect: (id: string) => void) {
  return mount(InvestigationSheet, {
    target: element("investigation-sheet"),
    props: { inspect },
  });
}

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
    true,
  );
  const panel = element("detail"),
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
  report.addEventListener("close", () => {
    hidePreview();
    clearPins(report);
    closeReference();
  });
  report.addEventListener("cancel", (event) => {
    if (!report.contains(panel)) return;
    event.preventDefault();
    closeReference();
  });
  function openReference(b: HTMLButtonElement) {
    if (report.contains(b)) returnChip = b;

    if (!report.contains(panel)) {
      panel.popover = "manual";
      report.append(panel);
    }
    panel.hidden = false;
    if (!panel.matches(":popover-open")) panel.showPopover();
  }

  return { openReference, closeReference };
}
