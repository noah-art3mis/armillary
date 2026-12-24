<script lang="ts">
  import { untrack } from "svelte";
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
    chip: (id: string) => HTMLButtonElement;
    t: Translate;
  } = $props();

  function chips(ids: string[]) {
    return (label: HTMLElement) => {
      const buttons = untrack(() => ids.map((id) => chip(id)));
      label.after(...buttons);
      return () => buttons.forEach((b) => b.remove());
    };
  }
</script>

{#if affected.length}
  <small {@attach chips(affected)}>{t("Affected conclusions")}</small>
{/if}
{#each Map.groupBy(items, (item) => item.label) as [label, group]}
  <div class="connection-group">
    <small {@attach chips(group.map((item) => item.id))}>{t(label)}</small>
  </div>
{/each}
