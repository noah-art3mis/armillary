import { reader } from "../prototype/reader.ts";
import type { ReplayEvent } from "./archive.ts";
import type { Translate } from "./step-text.ts";
import { intention } from "./step-text.ts";
// Prefer the recorded destination over the private name the agent gave a lead.
const publishers = new Map([
  ["washingtonpost.com", "The Washington Post"],
  ["abcnews.com", "ABC News"],
  ["ccsao.us", "Charles County State’s Attorney’s Office"],
  ["afp.com", "AFP"],
  ["aosfatos.org", "Aos Fatos"],
  ["instagram.com", "Instagram"],
  ["vejario.abril.com.br", "Veja Rio"],
]);
export function publisher(url: string) {
  const host = new URL(url).hostname.replace(/^www\./, "");
  for (const [domain, name] of publishers)
    if (host === domain || host.endsWith("." + domain)) return name;
  return host;
}
export function threadNames(
  history: readonly ReplayEvent[],
  { t, code }: { t: Translate; code: string } = reader(undefined, undefined),
) {
  const groups = Map.groupBy(
    history.filter((e) => e.type === "skill"),
    (e) => e.thread,
  );
  const names = new Map<string, string>();
  for (const [id, steps] of groups) {
    const first = steps[0];
    const site = first.trigger === "claim" ? null : publisher(first.trigger);
    let title = intention(first, t);
    if (!["en", "pt"].includes(code)) title = first.reason;
    else if (first.event === "submitted") title = "Check the original claim";
    else if (first.event === "lead" && !site)
      title = "Trace the original message";
    else if (first.event === "fact_check" && site)
      title =
        code === "pt"
          ? "Analisar a checagem " +
            (site === "Aos Fatos" ? "do " : "da ") +
            site
          : "Review " + site + "’s fact-check";
    else if (first.event === "media" && site) {
      const cited = steps.find((s) => s.citedBy === first.trigger);
      const target = cited ? publisher(cited.trigger) : null;
      title =
        code === "pt"
          ? target
            ? "Verificar a publicação no " +
              target +
              " citada " +
              (site === "Aos Fatos" ? "pelo " : "por ") +
              site
            : "Verificar a mídia citada por " + site
          : target
            ? "Check the " + target + " post cited by " + site
            : "Inspect the media linked by " + site;
    } else if (site) title = intention(first, t) + " · " + site;
    names.set(id, t(title));
  }
  return names;
}
