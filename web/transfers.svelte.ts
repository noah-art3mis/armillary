import { graphJSON } from "../projections/jsonld.ts";
import { archive, openArchive } from "../projections/archive.ts";
import { element } from "./elements.ts";
import type { transport } from "./transport.ts";
import type { Investigation } from "./workspace.ts";

type Session = {
  api: ReturnType<typeof transport>["api"];
  error: (message: string) => void;
  t: (key: string) => string;
  readonly current: Pick<Investigation, "events">;
  readonly hosted: boolean;
  open: (value: ReturnType<typeof openArchive>) => void;
};
function download(contents: BlobPart, name: string, type: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([contents], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href));
}
class Transfers {
  session!: Session;
  warning = $state("");
  exporting = $state(false);
  copied = $state(false);
  hosted = $state(false);
  toggle() {
    this.hosted = this.session.hosted;
    this.copied = false;
  }
  choose() {
    this.warning = "";
    element("archive").click();
  }
  async read(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    try {
      this.session.open(openArchive(await file.text()));
    } catch {
      const message = this.session.t(
        "Choose a saved Armillary case data file.",
      );
      if (element<HTMLDialogElement>("saved").open) this.warning = message;
      else this.session.error(message);
    }
  }
  async exportAll() {
    this.exporting = true;
    this.warning = "";
    try {
      download(
        await this.session.api("/api/cases/export"),
        "armillary.zip",
        "application/zip",
      );
    } catch {
      this.warning = this.session.t("Export failed. Try again.");
    } finally {
      this.exporting = false;
    }
  }
  save(graph: boolean) {
    element("menu").hidePopover();
    if (graph)
      download(
        graphJSON(this.session.current),
        "graph.jsonld",
        "application/ld+json",
      );
    else
      download(archive(this.session.current), "case.json", "application/json");
  }
  async copy() {
    const { error, t, hosted } = this.session;
    try {
      await navigator.clipboard.writeText(location.href);
      this.copied = true;
    } catch {
      error(
        t(
          hosted
            ? "Copy the address from your browser."
            : "Copy this local address from your browser.",
        ),
      );
    }
  }
}
export const transfers = new Transfers();
