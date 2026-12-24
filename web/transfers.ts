import { graphJSON } from "../projections/jsonld.ts";
import { archive, openArchive } from "../projections/archive.ts";
import { element as $, node } from "./elements.ts";
import type { transport } from "./transport.ts";
import type { Investigation } from "./workspace.ts";

export function installTransfers(session: {
  api: ReturnType<typeof transport>["api"];
  error: (message: string) => void;
  t: (key: string) => string;
  readonly current: Pick<Investigation, "events">;
  readonly hosted: boolean;
  open: (value: ReturnType<typeof openArchive>) => void;
}) {
  const { api, t, error, open } = session;
  $("import-case").onclick = () => {
    $("backup-error").textContent = "";
    $("archive").click();
  };
  $("archive").onchange = async () => {
    const file = $<HTMLInputElement>("archive").files?.[0];
    $<HTMLInputElement>("archive").value = "";
    if (!file) return;
    try {
      open(openArchive(await file.text()));
    } catch {
      const warning = t("Choose a saved Armillary case data file.");
      if ($<HTMLDialogElement>("saved").open)
        $("backup-error").textContent = warning;
      else error(warning);
    }
  };
  function download(contents: BlobPart, name: string, type: string) {
    const link = node("a", "");
    link.href = URL.createObjectURL(new Blob([contents], { type }));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href));
  }
  $("export-all").onclick = async () => {
    const button = $<HTMLButtonElement>("export-all");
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
    download(archive(session.current), "case.json", "application/json");
  };
  $("download").onclick = () => {
    $("menu").hidePopover();
    download(graphJSON(session.current), "graph.jsonld", "application/ld+json");
  };
  $("copy-link").onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      $("copy-link").querySelector("span")!.textContent = t(
        session.hosted ? "Copied" : "Copied · opens on this device",
      );
    } catch {
      error(
        t(
          session.hosted
            ? "Copy the address from your browser."
            : "Copy this local address from your browser.",
        ),
      );
    }
  };
  $("menu").addEventListener("toggle", (event) => {
    if (event.newState === "closed")
      $<HTMLDetailsElement>("advanced").open = false;
    $("copy-link").querySelector("span")!.textContent = t(
      session.hosted ? "Copy private case link" : "Copy local case link",
    );
  });
}
