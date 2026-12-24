<script lang="ts">
  import { Tabs } from "bits-ui";
  import { SvelteSet } from "svelte/reactivity";
  import type { Investigation } from "../domain/events.ts";
  import { icon } from "./icons.js";
  import {
    fold,
    search,
    type Cards,
    type Match,
    type Translate,
  } from "./panel-search.ts";

  let { inspect }: { inspect: (id: string) => void } = $props();
  let tab = $state("log");
  let order = $state<"type" | "path">("type");
  let query = $state("");
  let open = $state(false);
  let t = $state.raw<Translate>((s) => s);
  let cards = $state.raw<Cards>({});
  let investigation = $state.raw<Pick<Investigation, "id" | "events">>();
  let selected = $state<string | null>();
  const collapsed = new SvelteSet<string>();
  let cursor = -1;

  export function showLog() {
    tab = "log";
    query = "";
    cursor = -1;
  }

  export function draw() {
    open = !document.getElementById("notes")!.hidden;
  }

  export function update(
    data: Pick<Investigation, "id" | "events">,
    translate: Translate,
    index: Cards,
    selection?: string | null,
  ) {
    if (investigation?.id !== data.id) {
      showLog();
      order = "type";
      collapsed.clear();
    }
    investigation = data;
    cards = index;
    selected = selection;
    t = translate;
    draw();
  }

  const term = $derived(fold(query));
  const nodes = $derived(tab === "nodes");
  const results = $derived(
    open && investigation && (nodes || term)
      ? search(investigation.events, cards, t, nodes ? order : "log", term)
      : null,
  );

  function choose(item: Match) {
    if (!results) return;
    cursor = results.matches.indexOf(item);
    inspect(item.id);
  }
</script>

{#snippet card(item: Match)}
  <button
    type="button"
    class="chip case-match grid h-auto w-full flex-none gap-[5px] border-0 border-b border-(--line) px-1 py-3 text-left [font:14px/1.45_var(--font-body)] whitespace-normal wrap-anywhere hover:[&>strong]:text-(--a)"
    data-node={item.id}
    aria-pressed={selected === item.id}
    onclick={() => choose(item)}
  >
    <small class="text-[13px] text-(--muted)">
      {item.code} · {item.kind}{item.status ? " · " + item.status : ""}
    </small>
    <strong>{item.title}</strong>
    {#if item.detail && item.detail !== item.title}
      <span class="text-[13px] text-(--muted)">{item.detail}</span>
    {/if}
  </button>
{/snippet}

{#snippet matches()}
  {#if results}
    {#key tab + order + term}
      <div
        class="case-results flex min-h-0 flex-1 flex-col overflow-auto px-3.5 [scrollbar-width:thin]"
      >
        {#if term || !results.matches.length}
          <output class="text-[13px] text-(--muted)">
            {results.matches.length
              ? results.matches.length + " / " + results.total
              : t("No matches")}
          </output>
        {/if}
        {#if results.sections.length}
          {#each results.sections as { name, items } (name)}
            <details class="flex-none" open={!!term || !collapsed.has(name)}>
              <summary
                class="flex cursor-pointer items-center gap-2 border-b border-(--line) px-1 py-[9px] [font:600_14px/1.4_var(--font-body)] hover:text-(--a) focus-visible:text-(--a)"
                data-kind={name}
                onclick={(event) => {
                  if (term) return;
                  event.preventDefault();
                  if (!collapsed.delete(name)) collapsed.add(name);
                }}
              >
                <strong>{name}</strong>
                <span
                  class="me-auto font-(family-name:--font-mono) text-[13px] text-(--muted)"
                >
                  {items.length}
                </span>
              </summary>
              {#each items as item (item.id)}
                {@render card(item)}
              {/each}
            </details>
          {/each}
        {:else}
          {#each results.matches as item (item.id)}
            {@render card(item)}
          {/each}
        {/if}
      </div>
    {/key}
  {/if}
{/snippet}

<Tabs.Root
  bind:value={tab}
  onValueChange={() => (cursor = -1)}
  loop
  class="flex min-h-0 flex-1 flex-col"
>
  {#if open}
    <Tabs.List
      aria-label={t("Investigation log")}
      class="mx-3.5 flex rounded-lg bg-(--paper) p-[3px]"
    >
      {#each ["Log", "Nodes"] as name}
        <Tabs.Trigger
          value={name.toLowerCase()}
          class="flex-1 rounded-md p-1.5 text-[14px] text-(--muted) aria-selected:bg-[color-mix(in_srgb,var(--a)_14%,var(--paper))] aria-selected:text-(--a)"
        >
          {t(name)}
        </Tabs.Trigger>
      {/each}
    </Tabs.List>
    <label class="case-search relative mx-3.5 my-2.5 grid min-w-0">
      <span
        class="pointer-events-none absolute start-2 flex self-center text-(--muted)"
      >
        {@html icon("search", undefined)}
      </span>
      <input
        type="search"
        class="h-full min-h-(--compact-height) w-full min-w-0 rounded-(--radius-control) p-1 ps-7 [font:14px/1.3_var(--font-body)] text-ellipsis text-(--ink)"
        aria-label={t("Search this case")}
        placeholder={t("Search this case")}
        bind:value={query}
        oninput={() => (cursor = -1)}
        onkeydown={(event) => {
          if (event.key === "Escape") event.preventDefault();
          if (event.key === "Enter" && term && results?.matches.length) {
            event.preventDefault();
            choose(results.matches[(cursor + 1) % results.matches.length]);
            if (open) event.currentTarget.focus();
          }
        }}
      />
    </label>
    {#if nodes}
      <div class="node-order flex gap-1.5 px-3.5 pb-3">
        {#each ["type", "path"] as key}
          <button
            type="button"
            class="flex-1 px-[3px] py-[5px] [font:13px/1.3_var(--font-body)] aria-pressed:border-(--a) aria-pressed:text-(--a)"
            id={"order-" + key}
            aria-pressed={order === key}
            onclick={() => {
              order = key === "type" ? "type" : "path";
              cursor = -1;
            }}
          >
            {t(key === "type" ? "By type" : "In order")}
          </button>
        {/each}
      </div>
    {/if}
  {/if}
  <Tabs.Content value="log" class="flex min-h-0 flex-1 flex-col">
    <!-- The journal renderer owns these children. Keep its scroll and selection across tabs. -->
    <div id="conversation" hidden={!!term || nodes}></div>
    {#if !nodes}{@render matches()}{/if}
  </Tabs.Content>
  <Tabs.Content value="nodes" class="flex min-h-0 flex-1 flex-col">
    {#if nodes}{@render matches()}{/if}
  </Tabs.Content>
</Tabs.Root>
