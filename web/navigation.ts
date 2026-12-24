import { element as $ } from "./elements.ts";
import { caseUrl, type transport } from "./transport.ts";
import { workspace } from "./workspace.svelte.ts";
import { hidePreview } from "../prototype/preview.js";
import { clearReport } from "./journal-view.ts";
import type { homeSky } from "./sky.js";
import type { Investigation } from "./workspace.ts";
import type { View, Selection } from "./workbench.ts";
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

export function navigation({
  api,
  disconnect,
  navigateSky,
  showMethodology,
  selection,
  current,
  hosted,
  archive,
  dismiss,
  reset,
  tokens,
  home,
  showCase,
  error,
}: {
  api: ReturnType<typeof transport>["api"];
  disconnect(): void;
  navigateSky: ReturnType<typeof homeSky>;
  showMethodology(visible: boolean): void;
  selection(): Selection;
  current(): View | undefined;
  hosted(): boolean;
  archive(): Investigation | undefined;
  dismiss(): void;
  reset(): void;
  tokens(): void;
  home(): Promise<void>;
  showCase(data: Investigation, returnId?: string): void;
  error(message: string): void;
}) {
  let revision = 0;
  let methodPin: { hash: string; id: string } | undefined;
  async function navigate(data?: Investigation) {
    const selected = selection();
    const fromCase =
      !!current() && !$("example").hidden && !$("workbench").hidden;
    const returning = methodPin;
    methodPin =
      location.hash === "#methodology" && selected
        ? {
            hash: document.querySelector<HTMLAnchorElement>("#methodology > a")!
              .hash,
            id: selected,
          }
        : undefined;
    const n = ++revision;
    disconnect();
    const route = destination(location.hash, hosted(), !!archive());
    if (route === "tokens") workspace.pause();
    else workspace.clear();
    const toCase = route === "case" || route === "archive";
    const toHome = route === "home";
    const flight = navigateSky?.(
      toCase && $("home").getClientRects().length > 0,
      fromCase && toHome,
    );
    let revealHome;
    if (fromCase && toHome && flight) {
      $("workbench").inert = true;
      $("menu").hidePopover();
      revealHome = await flight;
      if (n !== revision) return;
    }
    dismiss();
    closeTransientDialogs();
    hidePreview();

    $("token-page").hidden = route !== "tokens";
    if (route === "tokens") {
      $("menu").hidePopover();
      $("workbench").hidden = false;
      showMethodology(false);
      tokens();
      $("workbench").inert = true;
      window.scrollTo(0, 0);
      return;
    }
    $("tokens").replaceChildren();
    $("workbench").inert = false;
    $<HTMLDialogElement>("report").close();
    clearReport($("report-content"));
    $<HTMLDialogElement>("relations").close();
    $("menu").hidePopover();
    $("detail").hidden = true;
    for (const id of ["save", "download", "copy-link", "spent", "replay"])
      $(id).hidden = true;
    $("workbench").hidden = route === "methodology";
    showMethodology(route === "methodology");
    reset();
    $("example").hidden = $("home").hidden = true;
    error("");
    try {
      if ($("workbench").hidden) return;
      if (!toCase) {
        try {
          await home();
        } finally {
          revealHome?.();
        }
        return;
      }

      const snapshot =
        route === "archive"
          ? archive()!
          : (data ??
            (await api(caseUrl(decodeURIComponent(location.hash.slice(6))))));
      if (n === revision) {
        showCase(
          snapshot,
          returning?.hash === location.hash ? returning.id : undefined,
        );
      }
    } catch (e) {
      if (n === revision) error(e instanceof Error ? e.message : String(e));
    }
  }
  followLocation(navigate, disconnect);

  return { navigate, revision: () => revision };
}
