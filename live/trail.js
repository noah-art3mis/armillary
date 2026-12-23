// The notebook keeps each observation. The map gives each publication one card.
export function trail(records, edges, finished) {
  const cards = {},
    focus = new Map(),
    urls = new Map(),
    keep = new Set(["claim"]),
    incoming = new Map();
  for (const [id, item] of Object.entries(records)) {
    if (id === "claim" || item.kind === "Finding" || item.kind === "Subclaim") {
      cards[id] = {
        ...item,
        parent:
          id === "claim"
            ? undefined
            : cards[item.parent]?.kind === "Subclaim"
              ? item.parent
              : "claim",
        sources: [],
        target:
          cards[item.parent]?.kind === "Subclaim" ? item.parent : undefined,
      };
      keep.add(id);
    } else if (item.url && item.kind !== "Action") {
      const key = urls.get(item.url) ?? id;
      urls.set(item.url, key);
      focus.set(id, key);
      cards[key] ??= {
        ...item,
        parent: "claim",
        edge: "",
        quotes: [],
        via: [],
        leads: [],
      };
      if (id.startsWith("citation-")) {
        const fact = "fact-" + id.split("-")[1];
        cards[key].quotes.push(id);
        keep.add(key);
        if (!cards[fact].sources.includes(key)) cards[fact].sources.push(key);
        if (cards[fact].sources.length === 1) cards[fact].parent = key;
      }
    }
  }
  for (const card of Object.values(cards)) {
    for (const premise of card.premises ?? []) {
      const source = focus.get(premise);
      if (source && !card.sources.includes(source)) card.sources.push(source);
    }
  }
  for (const edge of edges) {
    if (!["cites", "led_to"].includes(edge.type)) continue;
    const from = focus.get(edge.from),
      to = focus.get(edge.to);
    if (!from || !to || from === to) continue;
    if (!incoming.has(to)) incoming.set(to, new Map());
    const parents = incoming.get(to);
    if (!parents.has(from) || edge.type === "cites")
      parents.set(from, edge.type);
  }
  for (const [to, parents] of incoming) {
    for (const [from, type] of parents) {
      cards[to].via.push({ id: from, type });
      cards[from].leads.push({ id: to, type });
      // Only one discovery parent controls placement. Keep cross-links in the drawer.
      if (cards[to].parent !== "claim") continue;
      let ancestor = from;
      while (ancestor && ancestor !== to) ancestor = cards[ancestor].parent;
      if (!ancestor) {
        cards[to].parent = from;
        cards[to].edge = type;
      }
    }
  }
  if (finished && Object.values(cards).some((c) => c.quotes?.length)) {
    const pending = [...keep];
    while (pending.length) {
      for (const parent of incoming.get(pending.pop())?.keys() ?? []) {
        if (keep.has(parent)) continue;
        keep.add(parent);
        pending.push(parent);
      }
    }
    for (const id of Object.keys(cards)) if (!keep.has(id)) delete cards[id];
  }
  // Keep each source trail together even when one agent thread found several leads.
  for (const [id, card] of Object.entries(cards)) {
    if (id === "claim") continue;
    let root = id;
    while (cards[root].parent !== "claim") root = cards[root].parent;
    card.thread = root;
  }
  colourPaths(cards, "claim", (card) => [card.target, ...card.sources]);
  return { cards, focus };
}

// Colour connectors only. A publication is not itself a verdict.
export function colourPaths(cards, root, premises) {
  const paths = new Map();
  for (const [id, card] of Object.entries(cards)) {
    if (card.kind !== "Finding" || !card.stance || card.inactive) continue;
    for (let key of [id, ...premises(card, id)]) {
      while (key && key !== root && cards[key] && !cards[key].inactive) {
        if (!paths.has(key)) paths.set(key, new Set());
        const stances = paths.get(key);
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
