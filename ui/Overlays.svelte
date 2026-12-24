<script lang="ts">
  let { live }: { live: boolean } = $props();
</script>

<div
  id="citation-preview"
  popover="manual"
  role={live ? "group" : "tooltip"}
></div>
<dialog id="relations" aria-labelledby="relations-title">
  <button aria-label="Close connections" class="close" id="close-relations"
  ></button>
  <h3 id="relations-title"></h3>
  <div id="relationships"></div>
</dialog>
