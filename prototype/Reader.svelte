<script lang="ts">
  import { methodState } from "../ui/method-state.svelte.ts";
  import { records } from "./session.ts";
  let { id }: { id: string } = $props();
  const item = $derived(records[id]);
</script>

{#if item}
  <code
    class="block pr-9"
    id={methodState.visible ? undefined : "detail-title"}
  >
    {[item.code, item.label, item.date, item.place].join(" · ")}
  </code>
  <blockquote class="text-[19px]">{item.detail}</blockquote>
  {item.note}{#if item.url}{" "}
    <a href={item.url} target="_blank" rel="noreferrer">
      Read the source ↗
    </a>{/if}
{/if}
