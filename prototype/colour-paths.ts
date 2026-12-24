// Colour connectors only. A publication is not itself a verdict.
export function colourPaths<
  T extends {
    kind: string;
    stance?: string;
    inactive?: unknown;
    parent?: string;
    edgeStance?: string;
  },
>(
  cards: Record<string, T>,
  root: string,
  premises: (card: T, id: string) => Iterable<string | undefined>,
) {
  const paths = new Map<string, Set<string>>();
  for (const [id, card] of Object.entries(cards)) {
    if (card.kind !== "Finding" || !card.stance || card.inactive) continue;
    for (let key of [id, ...premises(card, id)]) {
      while (key && key !== root && cards[key] && !cards[key].inactive) {
        if (!paths.has(key)) paths.set(key, new Set());
        const stances = paths.get(key)!;
        if (stances.has(card.stance)) break;
        stances.add(card.stance);
        key = cards[key].parent;
      }
    }
  }
  for (const [id, stances] of paths) {
    cards[id].edgeStance =
      stances.has("supports") && stances.has("contradicts")
        ? "Conflicting"
        : ["supports", "contradicts", "contextualizes", "insufficient"].find(
            (value) => stances.has(value),
          );
  }
}
