import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  address,
  digest,
  extract,
  normalizeDocumentText,
  retrieve,
} from "../adapters/research/documents.js";
import { PublicError } from "../domain/rejection.js";

export function documents(dir, download) {
  const folder = join(dir, "documents");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const path = (url) => join(folder, digest(url) + ".json");
  function saved(url) {
    const file = path(url);
    if (!existsSync(file)) return null;
    return JSON.parse(readFileSync(file, "utf8"));
  }
  async function read(value) {
    const url = address(value);
    const prior = saved(url);
    if (prior) return prior;
    const { mime, body, finalUrl } = await retrieve(url, download);
    const sha256 = digest(body),
      file = "documents/" + sha256 + ".bin";
    const result = {
      url,
      at: new Date().toISOString(),
      file,
      sha256,
      mime,
      finalUrl,
      ...(await extract(body, mime, finalUrl)),
    };
    writeFileSync(join(dir, file), body, { mode: 0o600 });
    writeFileSync(path(url), JSON.stringify(result), { mode: 0o600 });
    return result;
  }
  return {
    read,
    async follow(from, to) {
      const parent = address(from),
        url = address(to);
      if (!saved(parent)?.links.some((l) => l.url === url))
        throw new PublicError("Select a link from the saved parent document");
      return { ...(await read(url)), parent };
    },
    match(value, quote) {
      if (!value.startsWith("https://")) return null;
      let url;
      try {
        url = address(value);
      } catch {
        return null;
      }
      const page = saved(url);
      return page?.text
        ? normalizeDocumentText(page.text).includes(
            normalizeDocumentText(quote),
          )
        : null;
    },
  };
}
