<script lang="ts">
  import type { Card } from "../prototype/graph.ts";
  import GraphCard from "./GraphCard.svelte";
  let {
    mounted,
    records,
    select,
    focus,
  }: {
    mounted: () => void;
    records: Record<string, Card>;
    select(id: string, event: MouseEvent): void;
    focus(id: string): void;
  } = $props();
  let active = $state<string | null>();
  export function selected() {
    return active;
  }
  export function highlight(id?: string | null) {
    active = id;
  }
</script>

{#each Object.entries(records) as [id, item], i (id)}
  <GraphCard
    mounted={i === 0 ? mounted : undefined}
    {id}
    {item}
    selected={active === id}
    onclick={(event) => select(id, event)}
    focus={() => focus(id)}
  />
{/each}
