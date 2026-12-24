<script lang="ts">
  import { labels } from "./labels.svelte.ts";
  import type { GraphControls } from "./graph-state.svelte.ts";
  let {
    controls,
    method = false,
  }: { controls: GraphControls; method?: boolean } = $props();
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
  <button
    id={method ? undefined : "zoom-out"}
    data-camera="zoom-out"
    aria-label={labels.t("Zoom out")}
    onclick={() => controls.zoom?.(1 / 1.25)}
  >
    −
  </button>
  <button
    id={method ? undefined : "pan-mode"}
    data-camera="pan-mode"
    aria-pressed={controls.panning}
    onclick={() => (controls.panning = !controls.panning)}
  >
    Pan
  </button>
  <button
    id={method ? undefined : "zoom-in"}
    data-camera="zoom-in"
    aria-label={labels.t("Zoom in")}
    onclick={() => controls.zoom?.(1.25)}
  >
    +
  </button>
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
  class={!method ? "pointer-events-auto shadow-[0_4px_14px_#0004]" : undefined}
  data-camera="minimap"
  aria-label="Minimap"
  title="Click to navigate"
  onclick={(event) => controls.navigate?.(event)}
>
  <svg viewBox="0 0 100 60" aria-hidden="true">
    <g></g>
    <rect />
  </svg>
</button>
