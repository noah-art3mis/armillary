<script lang="ts">
  import { labels } from "./labels.svelte.ts";
  let {
    live,
    method = false,
    view,
    choose,
  }: {
    live: boolean;
    method?: boolean;
    view: string;
    choose(view: string): void;
  } = $props();
</script>

<div
  class={[
    "control-row",
    live && !method
      ? "graph-pair flex flex-wrap items-center justify-center gap-0 bg-panel border border-line rounded-(--radius-control) [&>button]:rounded-none [&>button:first-child]:rounded-l-(--radius-control) [&>button:last-child]:rounded-r-(--radius-control)"
      : "flex items-center justify-center gap-[5px]",
    { "method-switch": method },
  ]}
>
  {#each ["Pyramid", ...(!live && !method ? ["Radial"] : []), "Constellation"] as layout (layout)}
    <button
      class={{ quiet: live }}
      data-layout={layout}
      aria-pressed={view === layout}
      onclick={() => choose(layout)}
    >
      <span class="max-[641px]:hidden" aria-hidden="true">
        {layout === "Pyramid" ? "△" : layout === "Radial" ? "◎" : "✺"}
      </span>
      {labels.t(layout)}
    </button>
  {/each}
</div>
