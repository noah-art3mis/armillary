<script lang="ts">
  import { sourceLink } from "../projections/graph.ts";
  import type { Translate } from "./panel-search.ts";
  import type { Reference } from "./reference.ts";
  let { data, t }: { data: Reference; t: Translate } = $props();
</script>

{#snippet link(label: string, url: string | null)}
  {#if url}
    <a href={url} target="_blank" rel="noopener noreferrer">
      {t(label)}
    </a>
  {/if}
{/snippet}
{#each data.evidence ?? [] as evidence}
  <h4>
    {[
      evidence.id,
      t(evidence.relevant ? "Relevant" : "Irrelevant"),
      evidence.stance,
      evidence.gold ? t("Fact-check") : "",
      evidence.date,
    ]
      .filter(Boolean)
      .join(" · ")}
  </h4>
  <p>{evidence.text}</p>
  {@render link("Source", sourceLink(evidence.url))}
{/each}
{#if data.justification}<p>{data.justification}</p>{/if}
{@render link("Original claim", sourceLink(data.original_claim_url))}
{@render link("Archive", sourceLink(data.cached_original_claim_url))}
{@render link("Fact-check", sourceLink(data.fact_checking_article))}
{#each data.questions ?? [] as question}
  <h4>{question.question}</h4>
  {#each question.answers ?? [] as answer}
    <p>
      {[answer.answer, answer.boolean_explanation].filter(Boolean).join(" ")}
    </p>
    {#if answer.answer_type || answer.source_medium}<small>
        {[answer.answer_type, answer.source_medium].filter(Boolean).join(" · ")}
      </small>{/if}
    {@render link("Source", sourceLink(answer.source_url))}
    {@render link("Archive", sourceLink(answer.cached_source_url))}
  {/each}
{/each}
