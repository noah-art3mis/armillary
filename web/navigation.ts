export function destination(hash: string, hosted: boolean, imported: boolean) {
  if (hash.startsWith("#case=")) return "case";
  if (hash === "#archive" && imported) return "archive";
  if (hash === "#tokens" && !hosted) return "tokens";
  if (hash === "#methodology") return "methodology";
  return "home";
}

// The report and its inspector stay mounted beneath the local token page.
export function closeTransientDialogs() {
  for (const dialog of document.querySelectorAll<HTMLDialogElement>(
    "dialog[open]:not(#report, #relations)",
  )) {
    if (dialog.id === "budget-sheet") dialog.close("cancel");
    else dialog.close();
  }
}

export function followLocation(navigate: () => void, disconnect: () => void) {
  window.onhashchange = () =>
    location.hash.startsWith("#sign-in=") ? location.reload() : navigate();
  window.addEventListener("pagehide", disconnect);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) navigate();
  });
}
