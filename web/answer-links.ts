import type { Chip, Citation } from "./journal-view.ts";
import type { InvestigationEvent } from "../domain/events.ts";
import type { SearchResult } from "../domain/events.ts";
import { isObservation } from "../domain/premises.ts";
import { sourceLink } from "../projections/graph.ts";

type Publisher = { id: string; title?: string; result?: SearchResult };

// A publisher mention is a navigation aid. It never creates an evidence link.
// Only use unambiguous publisher domains, preferring a saved copy of the same URL.
function publishers(events: InvestigationEvent[]) {
  const names = new Map<string, Map<string, Publisher>>();
  function add(event: InvestigationEvent, item: SearchResult) {
    const url = sourceLink(item.url);
    if (!url) return;
    const host = new URL(url).hostname.replace(/^www\./, "");
    const [name, suffix, ...rest] = host.split(".");
    if (!suffix || rest.length || !/^[a-z]+$/.test(name)) return;
    if (!names.has(name)) names.set(name, new Map<string, Publisher>());
    const urls = names.get(name)!;
    if (!urls.has(url) || event.type === "source")
      urls.set(url, {
        id: event.id,
        title: item.title,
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
export function answerLinks(
  body: Element,
  events: InvestigationEvent[],
  chip: Citation,
) {
  const annotations = new Map<Node, (Chip | string)[]>();
  const active = events.filter(
    (e) =>
      !["failed", "interrupted", "pending", "stopped", "outdated"].includes(
        e.status ?? "",
      ),
  );
  const knownIds = new Set(events.map((e) => e.id));
  const names = publishers(active);
  const targets = new Map(
    active
      .filter(
        (e) =>
          ["source", "assertion", "finding"].includes(e.type) ||
          isObservation(e),
      )
      .map((e) => [e.id, e]),
  );
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) {
    const text = walker.currentNode as Text;
    if (!text.parentElement?.closest("a,pre,code")) {
      text.data = text.data.replace(
        /\[([\w-]+(?:,\s*[\w-]+)+)\]/g,
        (match, group: string) => {
          const cited = group.split(/,\s*/);
          // A model sometimes repeats the source prefix on its own passages.
          // Require an explicit source or sibling passage in the same group.
          const parents = new Set(
            cited.map((id) => {
              const item = targets.get(id);
              return item && isObservation(item) ? item.parent : id;
            }),
          );
          const ids = cited.map((id) => {
            if (!/^source-e\d+$/.test(id) || knownIds.has(id)) return id;
            const passage = targets.get(id.slice("source-".length));
            return passage &&
              isObservation(passage) &&
              parents.has(passage.parent) &&
              targets.get(passage.parent)?.type === "source"
              ? passage.id
              : id;
          });
          return ids.every((id) => targets.has(id))
            ? "[" + ids.join("] [") + "]"
            : match;
        },
      );
      nodes.push(text);
    }
  }
  const explicit = new Set(
    nodes
      .filter((text) =>
        Array.from(text.data.matchAll(/\[([\w-]+)\]/g)).some((m) =>
          targets.has(m[1]),
        ),
      )
      .map((text) => text.parentElement?.closest("p,li") ?? text.parentElement),
  );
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
        if (
          explicit.has(
            text.parentElement?.closest("p,li") ?? text.parentElement,
          )
        )
          continue;
        let key = word.toLowerCase();
        let urls = names.get(key);
        // Publisher names can span adjacent title-cased words.
        let cursor = end;
        while (true) {
          const next = /^ +([A-Z][a-zA-Z]*)\b/.exec(text.data.slice(cursor));
          if (!next) break;
          key += next[1].toLowerCase();
          if (![...names.keys()].some((name) => name.startsWith(key))) break;
          cursor += next[0].length;
          if (names.has(key)) {
            end = cursor;
            urls = names.get(key);
          }
        }
        if (urls?.size !== 1) continue;
        const ref = urls.values().next().value!;
        // Ordinary title-case words need corroboration from the article headline.
        const name = text.data.slice(match.index, end);
        if (!/[A-Z]/.test(name.slice(1))) {
          const next = /^ +([a-zA-Z]+)\b/.exec(text.data.slice(end));
          if (
            !next ||
            !ref.title
              ?.toLowerCase()
              .split(/[^a-z]+/)
              .includes(next[1].toLowerCase())
          )
            continue;
        }
        parts.push(
          text.data.slice(start, end),
          "\u00a0",
          chip(ref.id, ref.result),
        );
      }
      start = end;
    }
    if (parts.length) annotations.set(text, [...parts, text.data.slice(start)]);
  }
  return annotations;
}
