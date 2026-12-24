<script lang="ts">
  import References from "./References.svelte";
  import { relations } from "./session.ts";
  let {
    id,
    select,
    sections,
  }: {
    id: string;
    select: (id: string) => void;
    sections: Map<string, string[]>;
  } = $props();
</script>

{#each relations[id] as relation (relation)}
  <div
    class="relation mt-[5px] flex items-baseline gap-2.5 text-[13px] text-muted"
  >
    {relation.predicate}<References ids={[relation.to]} {select} />
  </div>
{/each}
{#each sections as [section, lines] (section)}
  <h4>{section}</h4>
  {#each lines as line}<p>{line}</p>{/each}
{/each}
