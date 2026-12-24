import { homeState } from "./home-state.svelte.ts";
import { element as $ } from "./elements.ts";
import { caseUrl, type transport } from "./transport.ts";
import { workspace } from "./workspace.svelte.ts";
import { hidePreview } from "../prototype/preview.ts";
import { flushSync } from "svelte";
import type { homeSky } from "./sky.ts";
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
  home(): Promise<void>;
  showCase(data: Investigation, returnId?: string): void;
  error(message: string): void;
}) {
  let revision = 0;
  let methodPin: { hash: string; id: string } | undefined;
  async function navigate(data?: Investigation) {
    const selected = selection();
    const fromCase = !!current() && workspace.route !== "methodology";
    const returning = methodPin;
    methodPin =
      location.hash === "#methodology" && selected
        ? {
            hash: workspace.back,
            id: selected,
          }
        : undefined;
    const n = ++revision;
    disconnect();
    const route = destination(location.hash, hosted(), !!archive());
    workspace.pause();
    const toCase = route === "case" || route === "archive";
    const toHome = route === "home";
    const flight = navigateSky?.(
      toCase && homeState.visible,
      fromCase && toHome,
    );
    let revealHome;
    if (fromCase && toHome && flight) {
      workspace.returning = true;
      $("menu").hidePopover();
      revealHome = await flight;
      if (n !== revision) return;
    }
    dismiss();
    closeTransientDialogs();
    hidePreview();

    workspace.returning = false;
    workspace.route = route;
    if (route === "tokens") {
      $("menu").hidePopover();
      showMethodology(false);
      flushSync();
      window.scrollTo(0, 0);
      return;
    }
    workspace.clear();
    $<HTMLDialogElement>("report").close();

    $<HTMLDialogElement>("relations").close();
    $("menu").hidePopover();
    flushSync();
    showMethodology(route === "methodology");
    reset();
    homeState.visible = false;
    error("");
    try {
      if (route === "methodology") return;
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
  workspace.navigate = navigate;
  workspace.disconnect = disconnect;

  return { navigate, revision: () => revision };
}
