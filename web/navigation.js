import { $ } from "./dom.js";
import { showMethodology } from "../prototype/methodology.js";
import { hidePreview } from "../prototype/preview.js";
import { caseUrl } from "./transport.js";

export function navigation({
  api,
  disconnect,
  replay,
  navigateSky,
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
}) {
  let revision = 0;
  let methodPin;
  async function navigate(data) {
    const fromCase =
      !!current() && !$("example").hidden && !$("workbench").hidden;
    const returning = methodPin;
    methodPin =
      location.hash === "#methodology" && selection()
        ? {
            hash: document.querySelector("#methodology > a").hash,
            id: selection(),
          }
        : undefined;
    const n = ++revision;
    disconnect();
    const toTokens = !hosted() && location.hash === "#tokens";
    if (toTokens) replay.pause();
    else replay.exit();
    const toCase =
      location.hash.startsWith("#case=") ||
      (location.hash === "#archive" && archive());
    const toHome =
      !toCase && !["#tokens", "#methodology"].includes(location.hash);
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
    $("benchmark-reference").close();
    dismiss();
    $("knowledge-view").close();
    $("benchmark").close();
    $("saved").close();
    $("settings").close();
    $("privacy").close();
    $("models").close();
    $("search-providers").close();
    $("budget-sheet").close("cancel");
    hidePreview();

    $("token-page").hidden = !toTokens;
    if (toTokens) {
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
    $("report").close();
    $("report-content").replaceChildren();
    $("relations").close();
    $("menu").hidePopover();
    $("detail").hidden = true;
    for (const id of [
      "save",
      "download",
      "copy-link",
      "case-status",
      "spent",
      "replay",
    ])
      $(id).hidden = true;
    $("workbench").hidden = location.hash === "#methodology";
    showMethodology($("workbench").hidden);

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
        location.hash === "#archive"
          ? archive()
          : (data ??
            (await api(caseUrl(decodeURIComponent(location.hash.slice(6))))));
      if (n === revision) {
        showCase(
          snapshot,
          returning?.hash === location.hash ? returning.id : undefined,
        );
      }
    } catch (e) {
      if (n === revision) error(e.message);
    }
  }
  window.onhashchange = () =>
    location.hash.startsWith("#sign-in=") ? location.reload() : navigate();
  window.addEventListener("pagehide", disconnect);
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) navigate();
  });
  return { navigate, revision: () => revision };
}
