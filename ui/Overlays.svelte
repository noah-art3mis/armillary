<script lang="ts">
  import { labels } from "./labels.svelte.ts";
  import MethodReader from "../prototype/MethodReader.svelte";
  import MethodLinks from "../prototype/MethodLinks.svelte";
  import { methodState } from "./method-state.svelte.ts";
  import type { Snippet } from "svelte";
  let {
    live,
    preview,
    title,
    relationships,
  }: {
    live: boolean;
    preview?: Snippet;
    title?: string;
    relationships?: Snippet;
  } = $props();
</script>

<div id="citation-preview" popover="manual" role={live ? "group" : "tooltip"}>
  <div class="token-inspector">
    {#if preview}{@render preview()}{:else if methodState.preview}<MethodReader
        item={methodState.preview}
        preview
      />{/if}
  </div>
</div>
<dialog id="relations" aria-labelledby="relations-title">
  <button
    aria-label={labels.t("Close connections")}
    class="close"
    id="close-relations"
    onclick={(e) => e.currentTarget.closest("dialog")!.close()}
  ></button>
  <h3 id="relations-title">
    {methodState.visible ? methodState.item?.label : title}
  </h3>
  <div id="relationships">
    {#if methodState.visible && methodState.links}<MethodLinks
        {...methodState.links}
        withKinds
      />{:else}{@render relationships?.()}{/if}
  </div>
</dialog>
