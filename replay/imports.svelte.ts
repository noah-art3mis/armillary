import { loadArchive, type Archive } from "./archive.ts";
import { readCode } from "./share.ts";

export class ArchiveImports {
  error = $state("");
  #request = 0;
  #show: (data: Archive, link?: string) => void | Promise<void>;
  constructor(show: (data: Archive, link?: string) => void | Promise<void>) {
    this.#show = show;
  }
  cancel() {
    this.#request++;
    this.error = "";
  }
  async restore(load: () => Promise<Archive>, failure: string, link?: string) {
    const request = ++this.#request;
    const hash = location.hash;
    const current = () => request === this.#request && hash === location.hash;
    let archive: Archive;
    try {
      archive = await load();
    } catch {
      if (current()) this.error = failure;
      return false;
    }
    if (!current()) return false;
    this.error = "";
    if (!link && hash.startsWith("#run="))
      history.replaceState(null, "", location.pathname + location.search);
    await this.#show(archive, link);
    return true;
  }
  fromCode(code: string) {
    return this.restore(
      () => readCode(code),
      "Invalid or incomplete code. Ask for a fresh copy or the JSON file.",
    );
  }
  fromFile(file: File) {
    return this.restore(
      async () => loadArchive(JSON.parse(await file.text())),
      "Couldn’t open this investigation. Check the file and its version.",
    );
  }
}
