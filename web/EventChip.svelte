<script lang="ts">
  import type { Chip } from "./journal-view.ts";
  let {
    item,
    text,
    citation = false,
  }: { item: Chip; text?: string; citation?: boolean } = $props();
</script>

<button
  type="button"
  class={["chip", { citation }]}
  data-node={item.id}
  data-number={item.code}
  aria-label={citation ? "#" + item.code + " " + item.title : undefined}
  onclick={(e) => item.open(e.currentTarget)}
  {@attach citation ? item.preview : undefined}
>
  {#if text === undefined}{@html item.icon}{/if}{citation
    ? item.code
    : text || item.title}
</button>
