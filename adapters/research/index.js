import { PublicError } from "../../domain/rejection.js";
import { localObjects } from "../filesystem/objects.js";
import { originals } from "./objects.js";
import { publicationMetadata } from "./publication.js";
import { exa } from "../exa.js";

import {
  extract,
  address,
  retrieve,
  BlockedDocument,
} from "../../live/documents.js";
const images = new Map([
  ["image/png", (bytes) => bytes.toString("hex", 0, 8) === "89504e470d0a1a0a"],
  [
    "image/jpeg",
    (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  ],
  [
    "image/gif",
    (bytes) => ["GIF87a", "GIF89a"].includes(bytes.toString("latin1", 0, 6)),
  ],
  [
    "image/webp",
    (bytes) =>
      bytes.toString("latin1", 0, 4) === "RIFF" &&
      bytes.toString("latin1", 8, 12) === "WEBP",
  ],
]);

async function describe(bytes, mime, signal, url, inspectElement) {
  if (images.has(mime)) {
    if (!images.get(mime)(bytes))
      throw new PublicError("File does not match its image type");
    return { text: "", links: [] };
  }
  if (mime === "application/pdf" && bytes.toString("latin1", 0, 5) !== "%PDF-")
    throw new PublicError("File does not match PDF format");
  const details = await extract(
    bytes,
    mime === "text/markdown" ? "text/plain" : mime,
    url,
    { skipNavigation: true, inspectElement, signal },
  );
  return { ...details, text: details.text ?? "" };
}

export function verify(source, quote) {
  if (!["direct", "upload", "exa"].includes(source?.origin)) return null;
  if (typeof quote !== "string" || !quote.trim()) return null;
  if (source.pages) {
    const page = source.pages.findIndex((text) => text.includes(quote));
    return page === -1 ? null : { quote, locator: "Page " + (page + 1) };
  }
  const offset = source.text.indexOf(quote);
  if (offset === -1) return null;
  return {
    quote,
    locator: "Characters " + (offset + 1) + "–" + (offset + quote.length),
  };
}

export function createResearch({
  dir,
  objects = localObjects(dir),
  apiKey,
  fetch = globalThis.fetch,
  download,
  authorizeSearch,
}) {
  const { save, original } = originals(objects);

  const { search, contents, prices } = exa(apiKey, fetch, authorizeSearch);
  async function read(
    value,
    { signal, allowFallback = false, beforeFallback, endPublishedDate } = {},
  ) {
    const url = address(value);
    let document, direct;
    try {
      document = await retrieve(url, download, signal);
    } catch (error) {
      signal?.throwIfAborted();
      if (
        !allowFallback ||
        error instanceof BlockedDocument ||
        error instanceof TypeError
      )
        throw error;
    }
    signal?.throwIfAborted();
    if (document) {
      const { body, finalUrl } = document;
      const mime = document.mime.trim().toLowerCase();
      const metadata = endPublishedDate
        ? publicationMetadata(endPublishedDate, finalUrl)
        : undefined;
      const details = await describe(
        body,
        mime,
        signal,
        finalUrl,
        metadata?.visit,
      );
      signal?.throwIfAborted();
      if (metadata) Object.assign(details, metadata.check());
      direct = { ...(await save(body, mime)), finalUrl };
      signal?.throwIfAborted();
      if (details.text || images.has(mime) || !allowFallback) {
        return {
          ...details,
          ...direct,
          origin: "direct",
          title: details.title || finalUrl,
          url,
          cost: 0,
        };
      }
    }
    if (apiKey) beforeFallback?.();
    return contents(
      url,
      signal,
      async (copy) => ({
        ...copy,
        ...(direct ? { direct } : {}),
        ...(await save(Buffer.from(copy.text), "text/plain")),
        origin: "exa",
        url,
        links: [],
      }),
      endPublishedDate,
    );
  }
  return {
    prices,
    verify,
    original,
    read,
    search,
    async upload({ name, type, data }, signal) {
      signal?.throwIfAborted();
      if (typeof data !== "string" || !data.length)
        throw new PublicError("Empty upload");
      const bytes = Buffer.from(data, "base64");
      if (bytes.toString("base64") !== data)
        throw new PublicError("Invalid base64 upload");
      const details = await describe(bytes, type, signal);
      signal?.throwIfAborted();
      return {
        ...details,
        ...(await save(bytes, type)),
        origin: "upload",
        title: (type === "application/pdf" && details.title) || name,
        cost: 0,
      };
    },
  };
}
