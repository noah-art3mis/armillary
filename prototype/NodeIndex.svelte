<script lang="ts">
  import type { Index } from "./drawers.ts";
  let {
    source: cards,
    selected,
    select,
    members,
  }: {
    source: Index;
    selected?: string | null;
    select: (id: string) => void;
    members: WeakMap<HTMLElement, string[]>;
  } = $props();
  const groups = $derived(
    Map.groupBy(
      Object.keys(cards),
      (id) => cards[id].groupName ?? cards[id].kindName ?? cards[id].kind,
    ),
  );
</script>

{#each groups as [label, ids] (label)}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (the group heading previews all related cards on keyboard focus) -->
  <h4
    class="hover:text-accent focus-visible:text-accent mx-2 mt-[18px] mb-[5px] font-mono text-[11px] leading-[normal] font-normal uppercase tracking-[0.07em] text-muted"
    data-kind={cards[ids[0]].kind}
    tabindex="0"
    {@attach (heading) => {
      members.set(heading, ids);
    }}
  >
    {cards[ids[0]].group === "Leads" ? label + " (" + ids.length + ")" : label}
  </h4>
  {#each ids as id (id)}
    <button
      class="chip [&:is(:hover,:focus-visible,[aria-pressed=true])]:bg-[color-mix(in_srgb,var(--a)_9%,var(--panel))] font-normal bg-none m-0 flex w-full items-baseline gap-2.5 border-0 px-2 py-[7px] text-left font-body text-sm leading-[1.4] text-ink"
      data-node={id}
      aria-pressed={id === selected}
      onclick={() => select(id)}
    >
      <code class="flex-none font-mono text-xs font-normal">
        {cards[id].code}
      </code>{cards[id].summary ?? cards[id].detail}{cards[id].indexStatus
        ? " · " + cards[id].indexStatus
        : ""}
    </button>
  {/each}
{/each}
