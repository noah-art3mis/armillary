import type { Card } from "./graph.ts";
import { icon } from "../web/icons.ts";
import horizon from "./assets/horizon.svg?raw";

export type Topic = Card & { href?: string; icon: () => string };

export function readMethodology(template?: HTMLTemplateElement) {
  const source = template && document.importNode(template.content, true);
  const title = source?.querySelector("h1")!.textContent;

  // Each section groups ideas. Each list item describes how one reference
  // relates to the idea directly above it in docs/methodology.md.
  const records: Record<string, Topic> = {};
  function add(
    label: string,
    kind: string,
    parent: string | undefined,
    glyph: string,
    detail?: string,
    href?: string,
  ) {
    const id = "method-" + Object.keys(records).length;
    records[id] = {
      label,
      summary: label,
      kind,
      parent,
      detail,
      href,
      code: String(Object.keys(records).length + 1).padStart(2, "0"),
      date: "",
      place: "",
      icon: () => glyph,
    };
    return id;
  }
  const root = add("Armillary", "Methodology", undefined, horizon);
  let section: string | undefined, idea: string | undefined;
  for (const el of source?.children ?? []) {
    if (el.tagName === "H2") {
      section = add(el.textContent, "Question", root, icon("question"));
    } else if (el.tagName === "H3") {
      idea = add(
        el.textContent,
        "Idea",
        section,
        icon("finding"),
        el.nextElementSibling!.textContent,
      );
    } else if (el.tagName === "UL") {
      for (const entry of el.children) {
        const link = entry.querySelector("a")!;
        link.remove();
        add(
          link.textContent,
          link.title,
          idea,
          icon("source"),
          entry.textContent.trim(),
          link.href,
        );
      }
    }
  }
  const children = (id: string) =>
    Object.keys(records).filter((key) => records[key].parent === id);
  function related(id: string) {
    return [records[id].parent, ...children(id)].filter(
      (key): key is string => !!key,
    );
  }
  function branch(active: string) {
    const visible: Record<string, Topic> = {};
    function visit(id: string, parent?: string, thread?: string) {
      visible[id] = { ...records[id], parent, thread };
      for (const child of children(id)) visit(child, id, thread ?? child);
    }
    visit(active);
    return visible;
  }
  return { title, records, root, children, related, branch };
}
