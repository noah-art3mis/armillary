<script lang="ts">
  import type { Topic } from "./methodology.ts";
  let {
    records,
    root,
    children,
    choose,
  }: {
    records: Record<string, Topic>;
    root: string;
    children: (id: string) => string[];
    choose: (id: string) => void;
  } = $props();
  let active = $state<string>();
  export function select(id: string) {
    active = id;
  }
</script>

{#snippet topic(id: string)}
  <button
    class="chip m-0 bg-none bg-transparent [&:is(:hover,:focus-visible,[aria-current=true])]:bg-[color-mix(in_srgb,_var(--a)_9%,_var(--panel))] [&:is(:hover,:focus-visible,[aria-current=true])]:text-accent block w-full whitespace-normal border-0 px-2.5 text-left font-body {records[
      id
    ].kind === 'Idea'
      ? 'py-[5px] text-[14px] font-normal text-muted leading-[1.4]'
      : 'py-1.5 text-ink text-[15px] font-semibold leading-[1.35]'}"
    value={id}
    aria-current={active === id}
    onclick={() => choose(id)}
  >
    {id === root ? "All topics" : records[id].label}
  </button>
{/snippet}
{@render topic(root)}
{#each children(root) as id (id)}
  <section class="mt-3">
    {@render topic(id)}
    <ul class="mt-0.5 mb-0 mr-0 ml-3 border-l border-line pl-1.5">
      {#each children(id) as idea (idea)}
        <li>{@render topic(idea)}</li>
      {/each}
    </ul>
  </section>
{/each}
