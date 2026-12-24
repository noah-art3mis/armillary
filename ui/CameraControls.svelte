<script lang="ts">
  import { zoomButton } from "./Actions.svelte";
  import { labels } from "./labels.svelte.ts";
  import type { GraphControls } from "./graph-state.svelte.ts";
  let {
    controls,
    method = false,
    live = false,
  }: { controls: GraphControls; method?: boolean; live?: boolean } = $props();
</script>

{#snippet center()}
  <button
    id={method ? undefined : "center-map"}
    class={!method ? "border-0 text-muted hover:text-accent" : undefined}
    data-camera="center-map"
    title={labels.t("Recenter (Home)")}
    onclick={() => controls.center?.()}
  >
    {labels.t("Recenter")}
  </button>
{/snippet}
{#snippet zoom()}
  {@render zoomButton("out", {
    id: method ? undefined : "zoom-out",
    "data-camera": "zoom-out",
    onclick: () => controls.zoom?.(1 / 1.25),
  })}
  <button
    id={method ? undefined : "pan-mode"}
    class={method
      ? undefined
      : "hidden [@media(any-pointer:coarse)]:block aria-pressed:border-accent aria-pressed:text-accent"}
    data-camera="pan-mode"
    aria-pressed={controls.panning}
    onclick={() => (controls.panning = !controls.panning)}
  >
    Pan
  </button>
  {@render zoomButton("in", {
    id: method ? undefined : "zoom-in",
    "data-camera": "zoom-in",
    onclick: () => controls.zoom?.(1.25),
  })}
{/snippet}
{#if method}
  {@render zoom()}
  {@render center()}
{:else}
  {@render center()}
  <div class="zoom-tools flex items-center justify-center gap-[5px]">
    {@render zoom()}
  </div>
{/if}
<button
  id={method ? undefined : "minimap"}
  class={[
    method
      ? "w-20 h-12 p-px max-[851px]:w-14 max-[851px]:h-9"
      : "pointer-events-auto shadow-[0_4px_14px_#0004] h-19 p-[9px] cursor-crosshair bg-paper",
    !method && (live ? "col-span-full w-full m-0" : "w-[112px] mt-[5px]"),
  ]}
  data-camera="minimap"
  aria-label="Minimap"
  title="Click to navigate"
  onclick={(event) => controls.navigate?.(event)}
>
  <svg
    class="size-full [&_line]:stroke-muted [&_circle]:fill-[var(--assessment,var(--muted))] [&_circle.selected]:fill-[var(--assessment,var(--a))]"
    viewBox="0 0 100 60"
    aria-hidden="true"
  >
    <g></g>
    <rect
      class={method
        ? "stroke-accent fill-none"
        : "stroke-accent stroke-[1.5] fill-[color-mix(in_srgb,var(--a)_8%,transparent)]"}
    />
  </svg>
</button>
