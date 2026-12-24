<script lang="ts">
  import { workspace } from "./workspace.svelte.ts";
  import type { InspectorProps } from "./inspector.ts";
  import { caseHash } from "./home.ts";
  import { sourceLink } from "../projections/graph.ts";
  import { displayTime } from "./time.ts";
  import { excerpt } from "./excerpt.ts";
  import Prose from "./Prose.svelte";
  import { passageTable } from "./report-markdown.ts";
  import { mediaFor } from "./media.ts";
  import { reportDetail } from "./report-content.ts";
  import InspectorMedia from "./InspectorMedia.svelte";
  import InspectorLinks from "./InspectorLinks.svelte";
  import Qualifiers from "./Qualifiers.svelte";
  import PinButton from "./PinButton.svelte";

  let {
    titleId,
    event: e,
    title,
    description,
    stance,
    t,
    byId,
    caseTitle,
    parent,
    sources,
    actions,
    pin,
    preview,
    pinned,
  }: InspectorProps & { titleId?: string } = $props();
  const media = $derived(mediaFor(e));
  const context = $derived(
    !media && e.quote ? excerpt(parent?.detail ?? "", e.quote) : null,
  );
  const table = $derived(
    context && e.quote && passageTable(parent?.detail ?? "", e.quote, context),
  );
  const results = $derived(
    e.results?.map((result) => ({ result, url: sourceLink(result.url) })) ?? [],
  );
  const detail = $derived(
    e.type === "report" && e.classification ? reportDetail(e) : e.detail,
  );

  let stopButton = $state<HTMLButtonElement>();
</script>

{#if pin && preview}<PinButton {pin} label={t("Pin")} />{/if}
{#if !pinned}<small>{description}</small>{/if}
<h3
  class="font-body text-[length:inherit] leading-[inherit] font-semibold tracking-[normal] p-0 [&[id=sample-title]]:pr-6"
  id={titleId ?? (pin && !preview ? "detail-title" : undefined)}
>
  {title}
</h3>
{#if pin && !preview}<PinButton {pin} label={t("Pin")} />{/if}
{#if stance}<p class="card-assessment text-muted">{stance}</p>{/if}

{#each [["Original ↗", sourceLink(e.url)], [t("Archived ↗"), sourceLink(e.original, true)]] as [label, url]}
  {#if url}<a href={url} target="_blank" rel="noopener noreferrer">
      {label}
    </a>{/if}
{/each}
{#if media}
  <InspectorMedia {media} event={e} {t} correct={actions?.correct} />
{/if}
<Qualifiers event={e} {t} {byId} />
{#if e.uncertainty}<small>{t("Uncertainty")} · {e.uncertainty}</small>{/if}
{#if e.time || e.place}<small>
    {[displayTime(e.time), e.place].filter(Boolean).join(" · ")}
  </small>{/if}
{#if e.query}<code>{e.query}</code>{/if}
{#if e.excludedByDate}<small>
    {t("Excluded by date")} · {e.excludedByDate}
  </small>{/if}
{#if e.dateWarning || e.publishedDate}
  <small>
    {e.dateWarning ? t(e.dateWarning) : displayTime(e.publishedDate)}
  </small>
{/if}
{#if !media && e.quote}
  {#if table}<div
      {@attach (host) => {
        if (table) host.replaceChildren(table);
      }}
    ></div>{:else if context}<p>
      {context.before}<mark>{e.quote}</mark>{context.after}
    </p>
  {:else}<blockquote class="[#detail_&]:text-[19px]">{e.quote}</blockquote>{/if}
{/if}
{#each results as { result, url }}
  {#if url}<a href={url} target="_blank" rel="noopener noreferrer">
      {result.title || url}
    </a>
  {:else}<strong>{result.title || result.url || ""}</strong>{/if}
  {#if result.dateWarning || result.publishedDate}
    <small>
      {result.dateWarning
        ? t(result.dateWarning)
        : displayTime(result.publishedDate)}
    </small>
  {/if}
  {#if result.text}<div
      class="report-body flex-[0_0_100%] min-w-0 wrap-anywhere"
    >
      <Prose text={result.text} format="markdown" />
    </div>{/if}
{/each}
{#each e.cases ?? [] as id}
  <a href={caseHash(id)}>{caseTitle(id) ?? t("Earlier case") + " " + id}</a>
{/each}
{#if e.locator && !media && !/^Characters \d+–\d+$/.test(e.locator)}
  <small>{e.locator}</small>
{/if}
{#if !media && detail && detail !== e.title && !e.results?.length}
  {#if e.type === "report" || e.type === "source" || e.actor === "investigator"}
    <div class="report-body flex-[0_0_100%] min-w-0 wrap-anywhere">
      <Prose
        text={detail}
        format={e.type === "report" ? "report" : "markdown"}
        {...sources}
      />
    </div>
  {:else}<p><Prose text={detail} format="plain" {...sources} /></p>{/if}
{/if}
{#if actions}
  {#if actions.stop}
    <button
      type="button"
      class="control compact"
      onclick={(event) => actions?.stop?.(event.currentTarget)}
      disabled={!!stopButton && workspace.pending.has(stopButton)}
      bind:this={stopButton}
    >
      {t("Stop this thread")}
    </button>
  {/if}
  <InspectorLinks
    {t}
    items={actions.links}
    affected={actions.affected}
    chip={actions.chip}
  />
  {#if pinned && actions.connections}
    <button type="button" class="control compact" onclick={actions.connections}>
      {t("Connections")}
    </button>
  {/if}
{/if}
