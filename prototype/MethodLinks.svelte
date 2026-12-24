<script lang="ts">
  import type { Topic } from "./methodology.ts";
  let {
    ids,
    records,
    select,
    withKinds = false,
  }: {
    ids: string[];
    records: Record<string, Topic>;
    select: (id: string) => void;
    withKinds?: boolean;
  } = $props();
</script>

{#each ids as id (id)}
  {#if withKinds}<small>{records[id].kind}</small>{/if}
  <button
    class="chip"
    data-node={id}
    data-number={records[id].code}
    onclick={() => select(id)}
  >
    {@html records[id].icon()}{records[id].label}
  </button>
{/each}
