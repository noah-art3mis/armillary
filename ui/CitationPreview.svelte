<script lang="ts">
  import type { Snippet } from "svelte";
  import MethodReader from "../prototype/MethodReader.svelte";
  import { methodState } from "./method-state.svelte.ts";
  let { live, preview }: { live: boolean; preview?: Snippet } = $props();
</script>

<div id="citation-preview" popover="manual" role={live ? "group" : "tooltip"}>
  <div
    class="token-inspector"
    onfocusout={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null))
        event.currentTarget.parentElement?.hidePopover();
    }}
  >
    {#if preview}{@render preview()}{:else if methodState.preview}<MethodReader
        item={methodState.preview}
        preview
      />{/if}
  </div>
</div>
