import type { DefaultTreeAdapterTypes as Tree } from "parse5";
import type { Download } from "./documents.ts";
import type {
  SubmissionFile,
  SearchOptions,
} from "../../application/session.ts";
import { PublicError } from "../../domain/rejection.ts";
import { localObjects } from "../filesystem/objects.ts";
import { originals } from "./objects.ts";
import { publicationMetadata } from "./publication.ts";
import { exa } from "../exa.ts";

import { extract, address, retrieve, BlockedDocument } from "./documents.ts";
const images = new Map<string, (bytes: Buffer) => boolean>([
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

async function describe(
  bytes: Buffer,
  mime: string,
  signal?: AbortSignal,
  url?: string,
  inspectElement?: (element: Tree.Element) => void,
): Promise<{
  title?: string;
  text: string;
  links: { url: string; label: string }[];
  pages?: string[];
}> {
  if (images.has(mime)) {
    if (!images.get(mime)!(bytes))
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

export function createResearch(options: {
  dir: string;
  objects?: Parameters<typeof originals>[0];
  apiKey?: string;
  fetch?: typeof globalThis.fetch;
  download?: Download;
  authorizeSearch?: Parameters<typeof exa>[2];
}) {
  const {
    dir,
    objects = localObjects(dir),
    fetch = globalThis.fetch,
    download,
    authorizeSearch,
  } = options;
  const { save, original } = originals(objects);

  const { search, contents, prices } = exa(
    () => options.apiKey,
    fetch,
    authorizeSearch,
  );
  async function read(
    value: string,
    {
      signal,
      allowFallback = false,
      beforeFallback,
      endPublishedDate,
    }: SearchOptions & {
      allowFallback?: boolean;
      beforeFallback?: () => void;
    } = {},
  ) {
    const url = address(value);
    let document,
      direct:
        (Awaited<ReturnType<typeof save>> & { finalUrl: string }) | undefined;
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
    if (options.apiKey) beforeFallback?.();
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
    original,
    read,
    search,
    async upload({ name, type, data }: SubmissionFile, signal?: AbortSignal) {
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
