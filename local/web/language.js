import { partition } from "../../domain/history.js";
import { franc } from "franc-min";
import { reader } from "../../live/reader.js";
import pt from "./pt-BR.json" with { type: "json" };
import es from "./es.json" with { type: "json" };
const shared = reader(null, "pt-BR").t;
export const english = (key) => key;
const portuguese = (key) => (Object.hasOwn(pt, key) ? pt[key] : shared(key));
const spanish = (key) => (Object.hasOwn(es, key) ? es[key] : key);
export function translate(locale) {
  return locale === "pt-BR" ? portuguese : locale === "es" ? spanish : english;
}
export function languageFor(state, preference, browser) {
  if (["en", "pt-BR", "es"].includes(preference)) return preference;
  const fallback = { pt: "pt-BR", es: "es" }[browser?.split("-")[0]] ?? "en";
  if (!state) return fallback;
  const input = state.title ?? "";
  const codes = { por: "pt-BR", spa: "es", eng: "en" };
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
export function bindLabels(root) {
  const labels = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const n = walker.currentNode;
    if (n.parentElement.closest("script,style,option:not([value])")) continue;
    const key = n.data.trim().replace(/\s+/g, " ");
    if (!key || (portuguese(key) === key && spanish(key) === key)) continue;
    const original = n.data;
    labels.push((t) => {
      n.data = original.replace(/\S[\s\S]*\S|\S/, () => t(key));
    });
  }
  for (const attr of ["aria-label", "placeholder", "title"]) {
    for (const el of root.querySelectorAll("[" + attr + "]")) {
      const key = el.getAttribute(attr);
      if (portuguese(key) !== key || spanish(key) !== key)
        labels.push((t) => el.setAttribute(attr, t(key)));
    }
  }
  return (t) => {
    for (const apply of labels) apply(t);
  };
}
