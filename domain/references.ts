import { PublicError } from "./rejection.ts";
export function resolveReferences(events: { id: string }[], text: string) {
  const ids = new Map<string, { id: string; label: string }>();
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
