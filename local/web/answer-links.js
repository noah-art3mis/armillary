import { sourceLink } from "./events.js";

// A publisher mention is a navigation aid. It never creates an evidence link.
// Only use unambiguous publisher domains, preferring a saved copy of the same URL.
function publishers(events) {
  const names = new Map();
  function add(event, item) {
    const url = sourceLink(item.url);
    if (!url) return;
    const host = new URL(url).hostname.replace(/^www\./, "");
    const [name, suffix, ...rest] = host.split(".");
    if (!suffix || rest.length || !/^[a-z]+$/.test(name)) return;
    if (!names.has(name)) names.set(name, new Map());
    const urls = names.get(name);
    if (!urls.has(url) || event.type === "source")
      urls.set(url, {
        id: event.id,
        result:
          event.type === "search"
            ? { title: item.title || host, url }
            : undefined,
      });
  }
  for (const e of events) {
    if (e.type === "source") add(e, e);
    if (e.type === "search")
      for (const result of e.results ?? []) add(e, result);
  }
  return names;
}
export function annotateAnswer(body, events, chip) {
  const active = events.filter(
    (e) =>
      !["failed", "interrupted", "pending", "stopped", "outdated"].includes(
        e.status,
      ),
  );
  const names = publishers(active);
  const targets = new Map(
    active
      .filter((e) => ["source", "passage", "finding"].includes(e.type))
      .map((e) => [e.id, e]),
  );
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) {
    const text = walker.currentNode;
    if (!text.parentElement.closest("a,pre,code")) nodes.push(text);
  }
  for (const text of nodes) {
    const parts = [];
    let start = 0;
    for (const match of text.data.matchAll(
      /\[([\w-]+)\]|\b[A-Z][a-zA-Z]*\b/g,
    )) {
      const [word, id] = match;
      if (match.index < start) continue;
      let end = match.index + word.length;
      if (id) {
        if (!targets.has(id)) continue;
        parts.push(text.data.slice(start, match.index), chip(id));
      } else {
        let key = word.toLowerCase();
        let urls = names.get(key);
        // Publisher names can span adjacent title-cased words.
        while (!urls) {
          const next = /^ +([A-Z][a-zA-Z]*)\b/.exec(text.data.slice(end));
          if (!next) break;
          key += next[1].toLowerCase();
          if (![...names.keys()].some((name) => name.startsWith(key))) break;
          end += next[0].length;
          urls = names.get(key);
        }
        if (urls?.size !== 1) continue;
        const ref = urls.values().next().value;
        parts.push(
          text.data.slice(start, end),
          "\u00a0",
          chip(ref.id, ref.result),
        );
      }
      start = end;
    }
    if (parts.length) text.replaceWith(...parts, text.data.slice(start));
  }
}
