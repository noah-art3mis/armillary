<script lang="ts">
  import AssessmentBadge from "../ui/AssessmentBadge.svelte";
  import { methodState } from "../ui/method-state.svelte.ts";
  import { publisher } from "./threads.ts";
  import type { ReplayView } from "./view.ts";

  let {
    view,
    id,
    expanded,
    inspect,
  }: {
    view: ReplayView;
    id: string;
    expanded: boolean;
    inspect: (id: string) => void;
  } = $props();

  const item = $derived(view.records[id]);
  const card = $derived(view.cards[id]);
  const t = $derived(view.locale.t);
  const source = $derived(item.url ? new URL(item.url) : null);
  const href = $derived.by(() => {
    if (!source) return undefined;
    const link = new URL(source);
    if (id.startsWith("citation-")) {
      link.hash =
        link.hash.split(":~:")[0] +
        ":~:text=" +
        encodeURIComponent(item.detail).replaceAll("-", "%2D");
    }
    return link.href;
  });

  function sourceLabel(key: string) {
    const record = view.records[key];
    if (!record.url) return record.label;
    return item.url && publisher(item.url) === publisher(record.url)
      ? new URL(record.url).pathname
      : publisher(record.url);
  }
</script>

{#snippet chip(key: string, label = view.records[key].label)}
  <button
    type="button"
    class="chip max-w-full whitespace-normal"
    data-node={key}
    onclick={() => inspect(key)}
  >
    {view.records[key].code}
    {label}
  </button>
{/snippet}

{#snippet step(label: string, key: string)}
  <p>{t(label)} {@render chip(key, sourceLabel(key))}</p>
{/snippet}

<code class="block pr-9" id={methodState.visible ? undefined : "detail-title"}>
  {item.code} · {item.kindName}
</code>
{#if item.detail !== source?.hostname}<blockquote class="text-[19px]">
    {item.detail}
  </blockquote>{/if}
{const assessment = $derived(item.verdict ?? item.stance)}
{#if assessment}<AssessmentBadge
    value={assessment}
    label={item.assessment}
  />{/if}
{#if item.skills && !["Action", "Evidence", "Fact-check"].includes(item.kind)}
  <div class="my-[5px] block wrap-anywhere font-mono text-xs text-accent">
    {item.skills.join(" · ")}
  </div>
{/if}
{#if item.inactive}<strong>{item.inactive}</strong>
{:else if item.review}<p>{item.review}</p>{/if}
{#if item.capture}<p>{item.capture}</p>{/if}
{#if item.note}<p>{item.note}</p>{/if}
{#if source}<a {href} target="_blank" rel="noreferrer">
    {source.hostname} ↗
  </a>{/if}
{#if id === "claim" && view.archive.plan.submittedText}
  <h4>{t("Source")}</h4>
  <blockquote class="text-[19px]">{view.archive.plan.submittedText}</blockquote>
{/if}

{#each card?.sources ?? [] as key}
  {@render step("Evidence", key)}
{/each}
{#each card?.via ?? [] as hop}
  {@render step(hop.type === "cites" ? "Cited by" : "Found via", hop.id)}
{/each}
{#each card?.leads ?? [] as hop}
  {@render step(hop.type === "cites" ? "Cites" : "Led to", hop.id)}
{/each}
{#each card?.quotes ?? [] as key}
  {#if key !== id}<blockquote class="text-[19px]">
      {view.records[key].detail}
    </blockquote>
    {@render chip(key)}{/if}
{/each}
<div id="related" hidden={!expanded}>
  {#each item.links as key}{@render chip(key)}{/each}
</div>
