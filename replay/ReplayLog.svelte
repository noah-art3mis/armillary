<script lang="ts">
  import type { LogEntry } from "./log.ts";

  let { inspect }: { inspect: (id: string) => void } = $props();
  let entries = $state.raw<LogEntry[]>([]);

  export function setEntries(next: LogEntry[]) {
    entries = next;
  }
</script>

{#each entries as entry}
  <article class="entry">
    {#if entry.heading !== undefined}<strong>{entry.heading}</strong>{/if}
    {#if entry.scope !== undefined}<p class="claim-scope">{entry.scope}</p>{/if}
    <span>
      {#each entry.chips as chip (chip.id)}
        <button
          type="button"
          class="chip"
          data-node={chip.id}
          title={chip.title}
          aria-label={chip.code + " " + chip.title}
          onclick={() => inspect(chip.id)}
        >
          {chip.code}
        </button>
      {/each}
    </span>
    {#if entry.note}<p>{entry.note}</p>{/if}
  </article>
{/each}
