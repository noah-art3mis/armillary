import { mount } from "svelte";
import InvestigationSheet from "./InvestigationSheet.svelte";

const element = (id: string) => document.getElementById(id)!;

export function investigationSheet(inspect: (id: string) => void) {
  return mount(InvestigationSheet, {
    target: element("investigation-sheet"),
    props: { inspect },
  });
}

export function reportDialog(report: HTMLDialogElement) {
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
}
