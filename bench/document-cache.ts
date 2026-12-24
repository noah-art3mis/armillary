import { z } from "zod";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  address,
  digest,
  extract,
  normalizeDocumentText,
  retrieve,
  type Download,
} from "../adapters/research/documents.ts";
import { PublicError } from "../domain/rejection.ts";

export const documentCapture = z.object({
  url: z.string(),
  at: z.string(),
  file: z.string(),
  sha256: z.string(),
  mime: z.string(),
  finalUrl: z.string(),
  title: z.string().optional(),
  text: z.string().nullable(),
  links: z.array(z.object({ url: z.string(), label: z.string() })),
  pages: z.array(z.string()).optional(),
});
export function documents(dir: string, download?: Download) {
  const folder = join(dir, "documents");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const path = (url: string) => join(folder, digest(url) + ".json");
  function saved(url: string) {
    const file = path(url);
    if (!existsSync(file)) return null;
    return documentCapture.parse(JSON.parse(readFileSync(file, "utf8")));
  }
  async function read(value: string) {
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
    async follow(from: string, to: string) {
      const parent = address(from),
        url = address(to);
      if (!saved(parent)?.links.some((l) => l.url === url))
        throw new PublicError("Select a link from the saved parent document");
      return { ...(await read(url)), parent };
    },
    match(value: string, quote: string) {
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
