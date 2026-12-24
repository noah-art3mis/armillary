<script lang="ts">
  import { excerptStyle } from "./sheet-controls.ts";
  import type { Chip } from "./journal-view.ts";
  let {
    item,
    text,
    citation = false,
    excerpt = false,
  }: {
    item: Chip;
    text?: string;
    excerpt?: boolean;
    citation?: boolean;
  } = $props();
</script>

<button
  type="button"
  class={[
    "chip",
    { citation },
    excerpt && excerptStyle,
    excerpt && "[--preview-height:5lh]",
  ]}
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
