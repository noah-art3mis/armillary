<script lang="ts">
  import EventChip from "./EventChip.svelte";
  import type { Chip } from "./journal-view.ts";
  import type { connections } from "./events.ts";
  import type { Translate } from "./panel-search.ts";
  let {
    items,
    affected = [],
    chip,
    t,
  }: {
    items: ReturnType<typeof connections>;
    affected?: string[];
    chip: (id: string) => Chip;
    t: Translate;
  } = $props();
</script>

{#if affected.length}
  <small>{t("Affected conclusions")}</small>{#each affected as id}<EventChip
      item={chip(id)}
    />{/each}
{/if}
{#each Map.groupBy(items, (item) => item.label) as [label, group]}
  <div
    class="connection-group grid basis-full min-w-0 justify-items-start gap-1 [&_.chip]:wrap-anywhere"
  >
    <small>{t(label)}</small>{#each group as link}<EventChip
        item={chip(link.id)}
      />{/each}
  </div>
{/each}
