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
    { "graph-pair": live && !method, "method-switch": method },
  ]}
>
  {#each ["Pyramid", ...(!live && !method ? ["Radial"] : []), "Constellation"] as layout (layout)}
    <button
      class={{ quiet: live }}
      data-layout={layout}
      aria-pressed={view === layout}
      onclick={() => choose(layout)}
    >
      <span aria-hidden="true">
        {layout === "Pyramid" ? "△" : layout === "Radial" ? "◎" : "✺"}
      </span>
      {labels.t(layout)}
    </button>
  {/each}
</div>
