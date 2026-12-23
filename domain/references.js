import { PublicError } from "./rejection.js";
export function resolveReferences(events, text) {
  const ids = new Map();
  for (const [, n] of text.matchAll(/(?:^|[\s(,])#(\d+)\b/gu)) {
    const item = events[Number(n) - 1];
    if (!item)
      throw new PublicError(
        "Unknown item #" + n + ". Check the investigation log.",
      );
    if (!ids.has(item.id)) ids.set(item.id, { id: item.id, label: "#" + n });
  }
  return [...ids.values()];
}
