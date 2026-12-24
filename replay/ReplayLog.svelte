<script lang="ts">
  import type { LogEntry } from "./log.ts";

  let {
    entries,
    selected,
    inspect,
  }: {
    entries: LogEntry[];
    selected: string | null;
    inspect: (id: string) => void;
  } = $props();
</script>

{#each entries as entry}
  <article class="entry mx-4 wrap-anywhere">
    {#if entry.heading !== undefined}<strong class="block font-medium text-ink">
        {entry.heading}
      </strong>{/if}
    {#if entry.scope !== undefined}<p
        class="mt-2 whitespace-pre-line leading-normal"
      >
        {entry.scope}
      </p>{/if}
    <span class="my-2 flex flex-wrap gap-[5px]">
      {#each entry.chips as chip (chip.id)}
        <button
          type="button"
          class="chip inline-flex min-h-[26px] min-w-[30px] items-center justify-center wrap-anywhere rounded-md border border-line px-1.5 py-0.5 text-left font-mono text-xs leading-normal hover:bg-accent hover:text-panel focus-visible:bg-accent focus-visible:text-panel aria-pressed:bg-accent aria-pressed:text-panel"
          data-node={chip.id}
          aria-pressed={chip.id === selected}
          title={chip.title}
          aria-label={chip.code + " " + chip.title}
          onclick={() => inspect(chip.id)}
        >
          {chip.code}
        </button>
      {/each}
    </span>
    {#if entry.note}<p class="mt-2 leading-normal">{entry.note}</p>{/if}
  </article>
{/each}
