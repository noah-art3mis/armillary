<script lang="ts">
  import type { Archive } from "./archive.ts";
  import type { ReplayRecord } from "./layout.ts";
  import type { Report } from "./report.ts";
  import type { Translate } from "./step-text.ts";
  import { sourceDetails } from "./submission.ts";

  let {
    inspect,
  }: {
    inspect: (id: string, trigger: HTMLButtonElement) => void;
  } = $props();

  type Content = {
    report: Report;
    archive: Archive;
    records: Record<string, ReplayRecord>;
    t: Translate;
  };

  let content = $state.raw<Content | null>(null);

  const summary = $derived.by(() => {
    if (!content) return null;
    const { report, archive, records, t } = content;
    return {
      report,
      records,
      t,
      source: sourceDetails(archive, archive.events[0].text, t),
      originIndex: report.facts.findLastIndex(
        (fact) => fact.text === report.origin,
      ),
    };
  });

  export function show(next: Content | null) {
    content = next;
  }
</script>

{#snippet chip(id: string, records: Content["records"], label?: string)}
  <button
    type="button"
    class="chip"
    data-node={id}
    onclick={(e) => inspect(id, e.currentTarget)}
  >
    {label ?? records[id].code + " " + records[id].label}
  </button>
{/snippet}

{#snippet factRow(
  fact: Report["facts"][number],
  i: number,
  records: Content["records"],
)}
  <p
    class={{ unresolved: fact.status !== "checked" || !fact.citations.length }}
  >
    {fact.text + " "}{@render chip(
      "fact-" + i,
      records,
    )}{#each fact.citations as _, j}{@render chip(
        "citation-" + i + "-" + j,
        records,
      )}{/each}
  </p>
{/snippet}

<h3 id="report-title" hidden={!content?.report.headline}>
  {content?.report.headline ?? ""}
</h3>
{#if summary}
  <div id="report-summary">
    <span>{summary.t("Verdict")}</span><strong>
      {summary.t(summary.report.verdict)}
    </strong><span>
      {summary.t("Claim")}
    </span>
    <blockquote class="claim-text">{summary.report.claim}</blockquote>
    <span>{summary.t("Source")}</span>
    <div id="report-source">
      {#if summary.source.chip}
        {@render chip("claim", summary.records, summary.source.label)}
      {:else if summary.source.label}
        {summary.source.label}
      {/if}
      {#each summary.source.links as { label, href }}
        <a {href} target="_blank" rel="noreferrer" title={href}>
          {label + " ↗"}
        </a>
      {/each}
    </div>
    <span>{summary.t("Origin")}</span>
    <div class="report-origin">
      {#if summary.originIndex >= 0}
        {@render factRow(
          summary.report.facts[summary.originIndex],
          summary.originIndex,
          summary.records,
        )}
      {:else}
        {summary.report.origin ?? summary.t("Origin unresolved")}
      {/if}
    </div>
  </div>
  <div id="verification">
    {#if summary.report.summary}<p>{summary.report.summary}</p>{/if}
    {#each summary.report.facts as fact, i}
      {#if fact.text !== summary.report.origin}
        {@render factRow(fact, i, summary.records)}
      {/if}
    {/each}
  </div>
{/if}
