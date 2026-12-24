<script lang="ts">
  import References from "./References.svelte";
  import type { updates } from "./session.ts";
  let {
    history,
    select,
    selected,
  }: {
    history: typeof updates;
    selected: string;
    select: (id: string) => void;
  } = $props();
</script>

{#each history as entry (entry)}
  <p class="entry mx-4">
    {entry.text}<span class="mt-1 flex flex-wrap gap-x-3">
      <References ids={entry.refs} {select} {selected} />
    </span>
  </p>
{/each}
