import { $, node } from "./dom.js";
import { archive, openArchive } from "../projections/archive.js";
import { graphJSON } from "../projections/jsonld.js";
export function caseFiles({ api, account, t, error, current, navigate }) {
  let imported;
  $("import-case").onclick = () => {
    $("backup-error").textContent = "";
    $("archive").click();
  };
  $("archive").onchange = async () => {
    const file = $("archive").files[0];
    $("archive").value = "";
    if (!file) return;
    try {
      const value = openArchive(await file.text());
      imported = value;
      history.pushState(null, "", "#archive");
      navigate();
    } catch {
      const warning = t("Choose a saved Armillary case data file.");
      if ($("saved").open) $("backup-error").textContent = warning;
      else error(warning);
    }
  };
  function download(contents, name, type) {
    const link = node("a", "");
    link.href = URL.createObjectURL(new Blob([contents], { type }));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href));
  }
  $("export-all").onclick = async () => {
    const button = $("export-all");
    button.disabled = true;
    $("backup-error").textContent = "";
    try {
      download(
        await api("/api/cases/export"),
        "armillary.zip",
        "application/zip",
      );
    } catch {
      $("backup-error").textContent = t("Export failed. Try again.");
    } finally {
      button.disabled = false;
    }
  };
  $("save").onclick = () => {
    $("menu").hidePopover();
    download(archive(current()), "case.json", "application/json");
  };
  $("download").onclick = () => {
    $("menu").hidePopover();
    download(graphJSON(current()), "graph.jsonld", "application/ld+json");
  };
  $("copy-link").onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      $("copy-link").querySelector("span").textContent = t(
        account.enabled ? "Copied" : "Copied · opens on this device",
      );
    } catch {
      error(
        t(
          account.enabled
            ? "Copy the address from your browser."
            : "Copy this local address from your browser.",
        ),
      );
    }
  };
  $("menu").addEventListener("toggle", (event) => {
    if (event.newState === "closed") $("advanced").open = false;
    $("copy-link").querySelector("span").textContent = t(
      account.enabled ? "Copy private case link" : "Copy local case link",
    );
  });
  return {
    get imported() {
      return imported;
    },
  };
}
