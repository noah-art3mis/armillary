import type { Translate } from "./panel-search.ts";
import type { View } from "./workbench.ts";
import { partition } from "../domain/history.ts";
import { franc } from "franc-min";
import { reader } from "../prototype/reader.js";
import ptData from "./pt-BR.json" with { type: "json" };
import esData from "./es.json" with { type: "json" };

const pt: Record<string, string> = ptData,
  es: Record<string, string> = esData;
const shared = reader(null, "pt-BR").t;
export const english = (key: string): string => key;
const portuguese = (key: string): string =>
  Object.hasOwn(pt, key) ? pt[key] : shared(key);
const spanish = (key: string): string =>
  Object.hasOwn(es, key) ? es[key] : key;
export function translate(locale: string) {
  return locale === "pt-BR" ? portuguese : locale === "es" ? spanish : english;
}
export function languageFor(
  state: View | null | undefined,
  preference: string,
  browser: string,
) {
  if (["en", "pt-BR", "es"].includes(preference)) return preference;
  const fallback = { pt: "pt-BR", es: "es" }[browser?.split("-")[0]] ?? "en";
  if (!state) return fallback;
  const input = state.title ?? "";
  const codes: Record<string, string> = { por: "pt-BR", spa: "es", eng: "en" };
  if (/[¿¡]/.test(input)) return "es";
  if (
    /(?:^|\s)(?:é|não|uma|pela|foi|estão|para todos os)(?=\s|$)/iu.test(input)
  )
    return "pt-BR";
  const { verdict: report, investigation } = partition(state.events);
  const question = investigation.find((e) => e.type === "question");
  const text = [input, question?.title, report?.title, report?.detail]
    .filter(Boolean)
    .join(" ");
  return codes[franc(text)] ?? fallback;
}

// Bind the original interface strings once, before any case content is mounted.
// Preserve icons, input values and event listeners across language switches.
export function bindLabels(root: ParentNode) {
  const labels: ((t: Translate) => void)[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const n = walker.currentNode as Text;
    if (n.parentElement?.closest("script,style,option:not([value])")) continue;
    const key = n.data.trim().replace(/\s+/g, " ");
    if (!key || (portuguese(key) === key && spanish(key) === key)) continue;
    const original = n.data;
    labels.push((t) => {
      n.data = original.replace(/\S[\s\S]*\S|\S/, () => t(key));
    });
  }
  for (const attr of ["aria-label", "placeholder", "title"]) {
    for (const el of root.querySelectorAll("[" + attr + "]")) {
      const key = el.getAttribute(attr)!;
      if (portuguese(key) !== key || spanish(key) !== key)
        labels.push((t) => el.setAttribute(attr, t(key)));
    }
  }
  return (t: Translate) => {
    for (const apply of labels) apply(t);
  };
}
