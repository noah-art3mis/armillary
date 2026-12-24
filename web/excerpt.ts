import { passageTable } from "./report-markdown.js";
// Count Unicode characters, not UTF-16 code units. A quote is never shortened.
export function excerpt(text: string, quote: string) {
  const at = text.indexOf(quote);
  if (at < 0) return null;
  const room = Math.max(0, 480 - Array.from(quote).length);
  const before = Array.from(text.slice(0, at)),
    after = Array.from(text.slice(at + quote.length));
  const left = Math.min(
    before.length,
    Math.max(Math.floor(room / 2), room - after.length),
  );
  const right = Math.min(after.length, room - left);
  return {
    before:
      left === 0
        ? ""
        : before.length > left
          ? "…" + before.slice(before.length - left + 1).join("")
          : before.join(""),
    after:
      right === 0
        ? ""
        : after.length > right
          ? after.slice(0, right - 1).join("") + "…"
          : after.join(""),
  };
}

export function highlightedPassage(text: string, quote: string) {
  const parts = excerpt(text, quote);
  if (!parts) return null;
  const table = passageTable(text, quote, parts);
  if (table) return table;
  const p = document.createElement("p");
  const highlight = document.createElement("mark");
  highlight.textContent = quote;
  p.append(parts.before, highlight, parts.after);
  return p;
}
