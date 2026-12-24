<script lang="ts">
  import type { Archive } from "./archive.ts";
  import type { ReplayRecord } from "./layout.ts";
  import type { Report } from "./report.ts";
  import type { Translate } from "./step-text.ts";
  import { sourceDetails } from "./submission.ts";

  type Content = {
    report: Report;
    archive: Archive;
    records: Record<string, ReplayRecord>;
    t: Translate;
  };

  let {
    content,
    inspect,
  }: {
    content: Content | null;
    inspect: (id: string, trigger: HTMLButtonElement) => void;
  } = $props();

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
</script>

{#snippet chip(id: string, records: Content["records"], label?: string)}
  <button
    type="button"
    class="chip max-w-full whitespace-normal"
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
  origin = false,
)}
  <p
    class={{
      "m-0 border-0 bg-none p-0 [font:inherit]": origin,
      "border-l-2 border-l-[#ffce77] pl-2.5":
        fact.status !== "checked" || !fact.citations.length,
    }}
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

<h3
  id="report-title"
  class="mt-0 pr-9 leading-[1.17] text-inherit"
  hidden={!content?.report.headline}
>
  {content?.report.headline ?? ""}
</h3>
{#if summary}
  <div
    id="report-summary"
    class="my-[18px] grid grid-cols-[max-content_1fr] items-baseline gap-x-[18px] gap-y-3 rounded-xl border border-line bg-[color-mix(in_srgb,var(--panel),var(--a)_3%)] px-[18px] py-4 max-[580px]:grid-cols-1 max-[580px]:gap-[5px]"
  >
    <span
      class="font-mono text-[13px] leading-[normal] text-muted max-[580px]:not-first:mt-2"
    >
      {summary.t("Verdict")}
    </span><strong
      class="font-display text-[23px] leading-[normal] font-semibold text-(--verdict)"
    >
      {summary.t(summary.report.verdict)}
    </strong><span
      class="font-mono text-[13px] leading-[normal] text-muted max-[580px]:not-first:mt-2"
    >
      {summary.t("Claim")}
    </span>
    <blockquote class="m-0 border-0 bg-none p-0 [font:inherit]">
      {summary.report.claim}
    </blockquote>
    <span
      class="font-mono text-[13px] leading-[normal] text-muted max-[580px]:not-first:mt-2"
    >
      {summary.t("Source")}
    </span>
    <div
      id="report-source"
      class="flex min-w-0 flex-wrap items-baseline gap-x-3.5 gap-y-1.5"
    >
      {#if summary.source.chip}
        {@render chip("claim", summary.records, summary.source.label)}
      {:else if summary.source.label}
        {summary.source.label}
      {/if}
      {#each summary.source.links as { label, href }}
        <a
          class="text-sm text-accent underline underline-offset-[3px]"
          {href}
          target="_blank"
          rel="noreferrer"
          title={href}
        >
          {label + " ↗"}
        </a>
      {/each}
    </div>
    <span
      class="font-mono text-[13px] leading-[normal] text-muted max-[580px]:not-first:mt-2"
    >
      {summary.t("Origin")}
    </span>
    <div class="report-origin">
      {#if summary.originIndex >= 0}
        {@render factRow(
          summary.report.facts[summary.originIndex],
          summary.originIndex,
          summary.records,
          true,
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
