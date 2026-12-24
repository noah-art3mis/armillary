import { hidePreview } from "../prototype/preview.js";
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
    copyText,
    t,
  }: {
    select: (id: string | null | undefined) => void;
    clearPins: (report: HTMLDialogElement) => void;
    copyText: () => string;
    t: (key: string) => string;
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
  element("copy-report").onclick = async () => {
    try {
      await navigator.clipboard.writeText(copyText());
      element("copy-status").textContent = t("Copied");
    } catch {
      element("copy-status").textContent = t(
        "Copy failed. Select the report text to copy it manually.",
      );
    }
  };

  function openReference(b: HTMLButtonElement) {
    if (report.contains(b)) returnChip = b;

    if (!report.contains(panel)) {
      panel.popover = "manual";
      report.append(panel);
    }
    panel.hidden = false;
    if (!panel.matches(":popover-open")) panel.showPopover();
  }

  const body = report.querySelector<HTMLElement>(".report-sheet")!;
  element("open-report").onclick = () => {
    element("copy-status").textContent = "";
    element("menu").hidePopover();
    report.showModal();
    body.scrollTop = 0;
  };
  element("dismiss-report").onclick = element("close-report").onclick = () =>
    report.close();
  report.addEventListener("click", (event) => {
    if (event.target === report) report.close();
  });
  return { openReference, closeReference };
}
