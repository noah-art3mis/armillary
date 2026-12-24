<script lang="ts">
  import { methodState } from "../ui/method-state.svelte.ts";
  import { records } from "./session.ts";
  let id = $state<string>();
  const item = $derived(id ? records[id] : undefined);
  export function show(next: string) {
    id = next;
  }
</script>

{#if item}
  <code id={methodState.visible ? undefined : "detail-title"}>
    {[item.code, item.label, item.date, item.place].join(" · ")}
  </code>
  <blockquote class="text-[19px]">{item.detail}</blockquote>
  {item.note}{#if item.url}{" "}
    <a href={item.url} target="_blank" rel="noreferrer">
      Read the source ↗
    </a>{/if}
{/if}
