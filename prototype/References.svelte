<script lang="ts">
  import { records } from "./session.ts";
  let {
    ids,
    select,
    selected,
  }: { ids: string[]; selected?: string; select: (id: string) => void } =
    $props();
</script>

{#each ids as id (id)}
  <button
    class="chip"
    aria-pressed={selected === undefined ? undefined : selected === id}
    data-node={id}
    onclick={() => select(id)}
  >
    {records[id].code}
    {records[id].label}
  </button>
{/each}
