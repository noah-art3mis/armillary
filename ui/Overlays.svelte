<script lang="ts">
  import { labels } from "./labels.svelte.ts";
  let { live }: { live: boolean } = $props();
</script>

<div
  id="citation-preview"
  popover="manual"
  role={live ? "group" : "tooltip"}
></div>
<dialog id="relations" aria-labelledby="relations-title">
  <button
    aria-label={labels.t("Close connections")}
    class="close"
    id="close-relations"
  ></button>
  <!-- svelte-ignore a11y_missing_content (populated from the active document before display) -->
  <h3 id="relations-title"></h3>
  <div id="relationships"></div>
</dialog>
