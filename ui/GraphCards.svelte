<script lang="ts">
  import type { Card } from "../prototype/graph.ts";
  import GraphCard from "./GraphCard.svelte";
  let {
    records,
    select,
    focus,
  }: {
    records: Record<string, Card>;
    select(id: string, event: MouseEvent): void;
    focus(id: string): void;
  } = $props();
  let active = $state<string | null>();
  export function highlight(id?: string | null) {
    active = id;
  }
</script>

{#each Object.entries(records) as [id, item] (id)}
  <GraphCard
    {id}
    {item}
    selected={active === id}
    onclick={(event) => select(id, event)}
    focus={() => focus(id)}
  />
{/each}
