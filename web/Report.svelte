<script lang="ts">
  import EventChip from "./EventChip.svelte";
  import type { Chip, Citation } from "./journal-view.ts";
  import type { Comparison } from "./reference.ts";
  import BenchmarkComparison from "./BenchmarkComparison.svelte";
  import type { InvestigationEvent as Event } from "../domain/events.ts";
  import Prose from "./Prose.svelte";
  import { eventTitle } from "./events.ts";
  import { isObservation } from "../domain/premises.ts";
  import FrameCheck from "./FrameCheck.svelte";
  const evidenceLine =
    "evidence-line grid items-baseline gap-y-(--space-1) gap-x-(--space-2) font-body text-[14px]/[1.45] font-normal";
  import type { assessment } from "../projections/assessment.ts";
  import type { costSummary } from "./costs.ts";
  import {
    classification,
    reportDetail,
    reportHeading,
    type reportModel,
  } from "./report-content.ts";
  import type { ReportState, Row, Translate } from "./journal.ts";
  let {
    state,
    result,
    model,
    later,
    chip,
    citation,
    t,
    billing,
    loadReference,
  }: {
    state: ReportState;
    result: ReturnType<typeof assessment>;
    model: ReturnType<typeof reportModel>;
    later: Row[][];
    chip: (id: string) => Chip;
    citation?: Citation;
    t: Translate;
    billing: ReturnType<typeof costSummary>;
    loadReference?: Comparison;
  } = $props();

  const verdict = $derived(result.verdict);
  const { byId, coverage, answer, conclusion } = $derived(model);
  const settings = $derived.by(() => {
    const rows = [...billing.config];
    if (billing.modelId) rows.splice(1, 0, [t("Model ID"), billing.modelId]);
    return rows;
  });

  function evidence(event: Event) {
    type Group = { source?: Event; quotes: Event[] };
    const groups = new Map<string, Group>();
    const lines: (Event | Group)[] = [];
    for (const item of model.citations(event)) {
      const id = item.id;
      if (!isObservation(item)) {
        lines.push(item);
        continue;
      }
      const source = item.parent && byId.get(item.parent);
      const key = source ? source.id : id;
      let group = groups.get(key);
      if (!group) {
        group = { source: source || undefined, quotes: [] };
        groups.set(key, group);
        lines.push(group);
      }
      group.quotes.push(item);
    }
    return lines;
  }

  function revealDetails(event: MouseEvent) {
    const details = (event.currentTarget as HTMLElement).closest("details")!;
    requestAnimationFrame(async () => {
      if (!details.open) return;
      await Promise.allSettled(
        details
          .getAnimations({ subtree: true })
          .map((animation) => animation.finished),
      );
      if (details.open) details.scrollIntoView({ block: "start" });
    });
  }
</script>

{#snippet table(
  groups: (string | number)[][][],
  kind: "coverage" | "costs" | "rates",
)}
  <table
    class={[
      "coverage my-4 pb-3 border-b border-line font-body text-[13px]/[1.6] font-normal",
      kind === "rates"
        ? "table w-full table-fixed"
        : "grid grid-flow-col items-start auto-cols-[1fr] gap-4 max-[761px]:grid-flow-row max-[761px]:gap-2",
    ]}
  >
    {#if kind === "rates"}<caption class="text-left font-semibold pb-2">
        {t("Reference rates per million tokens")}
      </caption>{/if}
    {#each groups as rows}
      <tbody
        class={[
          kind === "rates"
            ? "table-row-group"
            : "table w-full max-[761px]:not-first:border-t max-[761px]:not-first:border-line max-[761px]:not-first:pt-2",
          kind !== "coverage" && "table-fixed",
          kind === "costs" && "last:[&>tr:last-child]:font-semibold",
        ]}
      >
        {#each rows as [name, value]}
          <tr>
            <th
              class={[
                "font-normal text-left text-muted",
                kind !== "coverage" && "w-[40%]",
              ]}
              scope="row"
            >
              {name}
            </th><td
              class={[
                "text-right font-mono pl-2",
                kind === "coverage" ? "whitespace-nowrap" : "wrap-anywhere",
              ]}
            >
              {value}
            </td>
          </tr>
        {/each}
      </tbody>
    {/each}
  </table>
{/snippet}

{#snippet detail(event: Event, text: string)}
  {#if text}
    {#if event.actor === "user"}<p>{text}</p>
    {:else}<div class="report-body">
        <Prose
          {text}
          events={state.events}
          citation={event === verdict || event.type === "finding"
            ? citation
            : undefined}
        />
      </div>{/if}
  {/if}
{/snippet}

{#snippet entry(event: Event)}
  <div
    class="report-entry [&+.report-entry]:border-t [&+.report-entry]:border-line [&+.report-entry]:mt-4 [&+.report-entry]:pt-4"
  >
    {#if event !== verdict}
      <h5 class="font-body text-[15px]/[1.45] font-semibold mb-2">
        {event.type === "report"
          ? t(classification(event)) + " · " + event.title
          : event.title}&nbsp;<EventChip item={chip(event.id)} citation />
      </h5>
    {/if}
    {#if event.detail && event.detail !== event.title}
      {@render detail(
        event,
        event === verdict ? reportDetail(event) : event.detail,
      )}
    {/if}
    {#each event.checks ?? [] as check}
      <FrameCheck {check} {t} byId={(id: string) => byId.get(id)} />
    {/each}
    {#each evidence(event) as line}
      {#if "quotes" in line}
        <div
          class="evidence-source grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 mt-4"
        >
          <div
            class={[
              evidenceLine,
              "col-span-full grid-cols-subgrid [&>.citation]:row-start-1 [&>.citation]:col-start-1",
            ]}
          >
            {#if line.source?.id}<EventChip
                item={chip(line.source?.id)}
                citation
              />{/if}
            {#if line.source}<strong>{eventTitle(line.source)}</strong>{/if}
          </div>
          <ul
            class="grid col-[2] grid-cols-[auto_minmax(0,1fr)] gap-x-2 p-0 m-0 list-none"
          >
            {#each line.quotes as quote}
              <li
                class={[
                  evidenceLine,
                  "relative mt-2 col-span-full grid-cols-subgrid",
                ]}
              >
                {#if quote.id}<EventChip item={chip(quote.id)} citation />{/if}
                <span>{eventTitle(quote)}</span>
              </li>
            {/each}
          </ul>
        </div>
      {:else}
        <div class={[evidenceLine, "mt-2 grid-cols-[auto_minmax(0,1fr)]"]}>
          {#if line.id}<EventChip item={chip(line.id)} citation />{/if}
          <span>{eventTitle(line)}</span>
        </div>
      {/if}
    {/each}
  </div>
{/snippet}

<div class="journal-report my-3 wrap-anywhere">
  <p class="report-summary text-center border-y border-line py-3 my-4">
    <strong
      id="report-classification"
      class="text-[color:var(--verdict,var(--muted))] font-display text-[18px]/[1.3] font-semibold"
    >
      {t(classification(verdict))}
    </strong>{#if conclusion}: <q>{state.title}</q>{/if}{#if verdict}<EventChip
        item={chip(verdict.id)}
        citation
      />{/if}
  </p>
  {#if !verdict || state.status !== "done"}<small
      class="block mb-[5px] font-mono text-[13px]/[1.45] font-normal text-muted"
    >
      {t(reportHeading(state, verdict))}
    </small>{/if}
  {#if verdict}
    {@render entry(verdict)}
  {:else}
    <p>
      {t(
        result.previous.length
          ? "The earlier assessment needs review."
          : state.status === "incomplete"
            ? "No report was accepted for this investigation."
            : "No verdict has been proposed yet.",
      )}
    </p>
  {/if}
  {#if answer?.detail}
    <h4
      class="mt-5.5 pt-[15px] border-t border-line font-display text-[20px]/[1.25] font-semibold mb-3"
    >
      {t("Investigator response")}
    </h4>
    <div class="report-body">
      <Prose text={answer.detail} events={state.events} {citation} />
    </div>
  {/if}
  {#each model.sections as [title, entries]}
    {#if entries.length}
      <section>
        <h4
          class="mt-5.5 pt-[15px] border-t border-line font-display text-[20px]/[1.25] font-semibold mb-3"
        >
          {t(title)}
        </h4>
        {#each entries as event}{@render entry(event)}{/each}
      </section>
    {/if}
  {/each}
  {#if later.length}
    <details class="my-3">
      <summary class="cursor-pointer text-accent">
        {t("After the report")}
      </summary>{@render table(later, "coverage")}
    </details>
  {/if}
  {#if result.previous.length}
    <details class="report-history my-3">
      <summary class="cursor-pointer text-accent">
        {t("Earlier assessments")}
      </summary>
      {#each result.previous as old}{@render entry(old)}{/each}
    </details>
  {/if}
  {#if coverage.length}
    <details class="report-coverage my-3">
      <summary class="cursor-pointer text-accent" onclick={revealDetails}>
        {t("Coverage")}
      </summary>
      {@render table(coverage, "coverage")}
    </details>
  {/if}
  <details class="report-costs my-3">
    <summary class="cursor-pointer text-accent" onclick={revealDetails}>
      {t("Model and costs")}
    </summary>
    {@render table([settings, billing.charges], "costs")}
    {#each billing.notes as note}<small
        class="block mb-[5px] font-mono text-[13px]/[1.45] font-normal text-muted"
      >
        {note}
      </small>{/each}
    {#if billing.rates.length}{@render table([billing.rates], "rates")}{/if}
  </details>
</div>

{#if loadReference}<BenchmarkComparison {loadReference} {t} />{/if}
