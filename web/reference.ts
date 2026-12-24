import { externalLink, node } from "./elements.ts";
import { sourceLink } from "../projections/graph.ts";
import type { Translate } from "./panel-search.ts";
export type Reference = {
  claim: string;
  label?: string;
  justification?: string;
  original_claim_url?: string;
  cached_original_claim_url?: string;
  fact_checking_article?: string;
  evidence?: Array<{
    id: string;
    relevant: boolean;
    stance: string;
    gold: boolean;
    date: string;
    text: string;
    url?: string;
  }>;
  questions?: Array<{
    question: string;
    answers?: Array<{
      answer: string;
      boolean_explanation?: string;
      answer_type?: string;
      source_medium?: string;
      source_url?: string;
      cached_source_url?: string;
    }>;
  }>;
};
export function renderReference(
  root: HTMLElement,
  data: Reference,
  t: Translate,
) {
  function link(label: string, value?: string) {
    const href = sourceLink(value);
    if (!href) return;
    root.append(externalLink(t(label), href));
  }
  for (const e of data.evidence ?? []) {
    root.append(
      node(
        "h4",
        [
          e.id,
          t(e.relevant ? "Relevant" : "Irrelevant"),
          e.stance,
          e.gold ? t("Fact-check") : "",
          e.date,
        ]
          .filter(Boolean)
          .join(" · "),
      ),
      node("p", e.text),
    );
    link("Source", e.url);
  }
  if (data.justification) root.append(node("p", data.justification));
  link("Original claim", data.original_claim_url);
  link("Archive", data.cached_original_claim_url);
  link("Fact-check", data.fact_checking_article);
  for (const q of data.questions ?? []) {
    root.append(node("h4", q.question));
    for (const answer of q.answers ?? []) {
      root.append(
        node(
          "p",
          [answer.answer, answer.boolean_explanation].filter(Boolean).join(" "),
        ),
      );
      const metadata = [answer.answer_type, answer.source_medium].filter(
        Boolean,
      );
      if (metadata.length) root.append(node("small", metadata.join(" · ")));
      link("Source", answer.source_url);
      link("Archive", answer.cached_source_url);
    }
  }
}
