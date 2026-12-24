import type { Document } from "./events.ts";
export function verify(source: Document, quote: string) {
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
