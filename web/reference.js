import { sourceLink } from "../projections/graph.js";
import { node, externalLink } from "./dom.js";
export function renderReference(root, data, t) {
  function link(label, value) {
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
