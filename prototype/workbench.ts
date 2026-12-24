import { element as $ } from "../web/elements.ts";

import { mountChrome } from "./chrome.ts";

export const stopChrome = mountChrome();

const report = $<HTMLDialogElement>("report");
$("open-report").onclick = () => {
  $("copy-status").textContent = "";
  $("menu").hidePopover();
  report.showModal();
  document.querySelector(".report-sheet")!.scrollTop = 0;
};
$("report").addEventListener("click", (event) => {
  if (event.target !== report) return;
  const r = report.getBoundingClientRect();
  if (
    event.clientX < r.left ||
    event.clientX > r.right ||
    event.clientY < r.top ||
    event.clientY > r.bottom
  )
    report.close();
});
$("dismiss-report").onclick = $("close-report").onclick = () => report.close();
$("copy-report").onclick = async () => {
  const summary = report.querySelector("#report-summary");
  const text = summary
    ? [
        $("report-title").textContent,
        ...Array.from(summary.children, (node) =>
          node.id === "report-source"
            ? [
                (node as HTMLElement).innerText,
                ...Array.from(node.querySelectorAll("a"), (link) => link.href),
              ].join("\n")
            : (node as HTMLElement).innerText,
        ),
        ...Array.from(
          document.querySelectorAll<HTMLElement>("#verification p"),
          (p) => p.innerText,
        ),
      ]
        .filter(Boolean)
        .join("\n\n")
    : Array.from(
        report
          .querySelector(".report-sheet")!
          .querySelectorAll("h3, blockquote, small, p"),
        (el) => el.textContent,
      ).join("\n\n");
  try {
    await navigator.clipboard.writeText(text);
    $("copy-status").textContent = report.dataset.copied ?? "Copied";
  } catch {
    $("copy-status").textContent =
      report.dataset.copyError ??
      "Couldn’t copy. Select and copy the report text manually.";
  }
};

export { report };
