<script lang="ts">
  import type { Topic } from "./methodology.ts";
  let { item, preview }: { item: Topic; preview: boolean } = $props();
</script>

<small>#{item.code} · {item.kind}</small>
<h3
  id={preview ? undefined : "detail-title"}
  class={["my-1.5", !preview && "block pr-9"]}
>
  {item.label}
</h3>
{#if item.detail}<p class="my-1.5">{item.detail}</p>{/if}
{#if item.href}<a href={item.href} target="_blank" rel="noreferrer">
    Original ↗
  </a>{/if}
