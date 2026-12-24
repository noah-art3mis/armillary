<script lang="ts">
  import type { Comparison } from "./reference.ts";
  import BenchmarkComparison from "./BenchmarkComparison.svelte";
  import type { InvestigationEvent as Event } from "../domain/events.ts";
  import { annotateAnswer } from "./answer-links.ts";
  import { reportBody } from "./report-markdown.ts";
  import { eventTitle } from "./events.ts";
  import { isObservation } from "../domain/premises.ts";
  import { checkLabel } from "./check-target.ts";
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
    t,
    billing,
    loadReference,
    historyOpen,
    coverageOpen,
    costsOpen,
  }: {
    state: ReportState;
    result: ReturnType<typeof assessment>;
    model: ReturnType<typeof reportModel>;
    later: Row[][];
    chip: (id: string) => HTMLButtonElement;
    t: Translate;
    billing: ReturnType<typeof costSummary>;
    loadReference?: () => Promise<Comparison>;
    historyOpen: boolean;
    coverageOpen: boolean;
    costsOpen: boolean;
  } = $props();

  const verdict = $derived(result.verdict);
  const { byId, coverage, answer, conclusion } = $derived(model);
  const settings = $derived.by(() => {
    const rows = [...billing.config];
    if (billing.modelId) rows.splice(1, 0, [t("Model ID"), billing.modelId]);
    return rows;
  });

  function prose(text: string, citations: boolean) {
    return (host: HTMLElement) => {
      const body = reportBody(text);
      if (citations) annotateAnswer(body, state.events, chip);
      host.replaceChildren(...body.childNodes);
    };
  }

  function link(id?: string, first = false) {
    return (host: HTMLElement) => {
      if (!id) return;
      const button = chip(id);
      if (first) host.prepend(button);
      else host.append(button);
      return () => button.remove();
    };
  }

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

{#snippet table(groups: (string | number)[][][], caption?: string)}
  <table class="coverage">
    {#if caption}<caption>{caption}</caption>{/if}
    {#each groups as rows}
      <tbody>
        {#each rows as [name, value]}
          <tr><th scope="row">{name}</th><td>{value}</td></tr>
        {/each}
      </tbody>
    {/each}
  </table>
{/snippet}

{#snippet detail(event: Event, text: string)}
  {#if text}
    {#if event.actor === "user"}<p>{text}</p>
    {:else}<div
        class="report-body"
        {@attach prose(text, event === verdict || event.type === "finding")}
      ></div>{/if}
  {/if}
{/snippet}

{#snippet entry(event: Event)}
  <div class="report-entry">
    {#if event !== verdict}
      <h5 {@attach link(event.id)}>
        {event.type === "report"
          ? t(classification(event)) + " · " + event.title
          : event.title}&nbsp;
      </h5>
    {/if}
    {#if event.detail && event.detail !== event.title}
      {@render detail(
        event,
        event === verdict ? reportDetail(event) : event.detail,
      )}
    {/if}
    {#each event.checks ?? [] as check}
      <div class="frame-check">
        <strong>{checkLabel(check, (id: string) => byId.get(id), t)}</strong>
        <div>{check.reason}</div>
      </div>
    {/each}
    {#each evidence(event) as line}
      {#if "quotes" in line}
        <div class="evidence-source">
          <div class="evidence-line" {@attach link(line.source?.id, true)}>
            {#if line.source}<strong>{eventTitle(line.source)}</strong>{/if}
          </div>
          <ul>
            {#each line.quotes as quote}
              <li class="evidence-line" {@attach link(quote.id, true)}>
                <span>{eventTitle(quote)}</span>
              </li>
            {/each}
          </ul>
        </div>
      {:else}
        <div class="evidence-line" {@attach link(line.id, true)}>
          <span>{eventTitle(line)}</span>
        </div>
      {/if}
    {/each}
  </div>
{/snippet}

<div class="journal-report my-3 wrap-anywhere">
  <p class="report-summary" {@attach link(verdict?.id)}>
    <strong id="report-classification">
      {t(classification(verdict))}
    </strong>{#if conclusion}: <q>{state.title}</q>{/if}
  </p>
  {#if !verdict || state.status !== "done"}<small>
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
    <h4>{t("Investigator response")}</h4>
    <div class="report-body" {@attach prose(answer.detail, true)}></div>
  {/if}
  {#each model.sections as [title, entries]}
    {#if entries.length}
      <section>
        <h4>{t(title)}</h4>
        {#each entries as event}{@render entry(event)}{/each}
      </section>
    {/if}
  {/each}
  {#if later.length}
    <details>
      <summary>{t("After the report")}</summary>{@render table(later)}
    </details>
  {/if}
  {#if result.previous.length}
    <details class="report-history" open={historyOpen}>
      <summary>{t("Earlier assessments")}</summary>
      {#each result.previous as old}{@render entry(old)}{/each}
    </details>
  {/if}
  {#if coverage.length}
    <details class="report-coverage" open={coverageOpen}>
      <summary onclick={revealDetails}>{t("Coverage")}</summary>
      {@render table(coverage)}
    </details>
  {/if}
  <details class="report-costs" open={costsOpen}>
    <summary onclick={revealDetails}>{t("Model and costs")}</summary>
    {@render table([settings, billing.charges])}
    {#each billing.notes as note}<small>{note}</small>{/each}
    {#if billing.rates.length}{@render table(
        [billing.rates],
        t("Reference rates per million tokens"),
      )}{/if}
  </details>
</div>

{#if loadReference}<BenchmarkComparison {loadReference} {t} />{/if}
