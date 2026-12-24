<script lang="ts">
  import Journal from "./Journal.svelte";
  import { workspace } from "./workspace.svelte.ts";
  import { followLog } from "./journal-view.ts";
  let conversation: HTMLDivElement;
  let scroll: ReturnType<typeof followLog>;
  $effect(() => {
    scroll = followLog(conversation);
    return scroll.destroy;
  });
  $effect.pre(() => {
    const id = workspace.view?.id;
    if (id && workspace.journal) scroll?.before(id);
  });
  $effect(() => {
    if (workspace.journal) scroll?.restore();
  });

  import { caseTab, caseQuery } from "./sheet-controls.ts";
  import { previewText } from "./read-more.ts";
  import { tick } from "svelte";
  import { Tabs } from "bits-ui";
  import { SvelteSet } from "svelte/reactivity";
  import type { Investigation } from "../domain/events.ts";
  import { icon } from "./icons.ts";
  import {
    fold,
    search,
    type Cards,
    type Match,
    type Translate,
  } from "./panel-search.ts";

  let { inspect }: { inspect: (id: string) => void } = $props();
  let tab = $state("log");
  const reading = new Set<string>();
  let query = $state("");
  let open = $state(false);
  let t = $state.raw<Translate>((s) => s);
  let cards = $state.raw<Cards>({});
  let investigation = $state.raw<Pick<Investigation, "id" | "events">>();
  let selected = $state<string | null>();
  const expanded = new SvelteSet<string>();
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
      reading.clear();
      expanded.clear();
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
      ? search(investigation.events, cards, t, nodes ? "type" : "log", term)
      : null,
  );

  async function choose(item: Match) {
    if (!results) return;
    if (item.update) {
      const entry = document.querySelector<HTMLElement>(
        `#conversation article[data-event="${CSS.escape(item.id)}"]`,
      );
      if (entry) {
        showLog();
        await tick();
        entry.tabIndex = -1;
        entry.focus({ preventScroll: true });
        entry.scrollIntoView({ block: "center" });
      }
      return;
    }
    cursor = results.matches.indexOf(item);
    inspect(item.id);
  }
</script>

{#snippet card(item: Match)}
  <div
    class="case-row"
    {@attach (row) =>
      previewText(row.querySelector(".excerpt")!, t, row, reading, item.id)}
  >
    <button
      type="button"
      class="chip case-match"
      data-node={item.id}
      aria-pressed={selected === item.id}
      onclick={() => choose(item)}
    >
      <small class="text-[13px] text-(--muted)">
        {[item.code, nodes ? item.status : item.kind]
          .filter(Boolean)
          .join(" · ")}
      </small>
      <span class="excerpt">
        {#if item.update}<span class="text-(--muted)">
            {item.title}
          </span>{:else}<strong>{item.title}</strong>{/if}
        {#if item.detail && item.detail !== item.title}<span
            class="text-(--muted)"
          >
            {item.detail}
          </span>{/if}
      </span>
    </button>
  </div>
{/snippet}

{#snippet matches()}
  {#if results}
    {#key tab + term}
      <div
        data-nodes={nodes || undefined}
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
          {#each results.sections as { type, name, items } (type)}
            <details class="flex-none" open={!!term || expanded.has(type)}>
              <summary
                data-kind={name}
                onclick={(event) => {
                  if (term) return;
                  event.preventDefault();
                  if (!expanded.delete(type)) expanded.add(type);
                }}
              >
                <strong>{name}</strong>
                <span>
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
        <Tabs.Trigger value={name.toLowerCase()} class={caseTab}>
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
        class={caseQuery}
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
  {/if}
  <Tabs.Content value="log" class="flex min-h-0 flex-1 flex-col">
    <div
      id="conversation"
      bind:this={conversation}
      data-view={workspace.logStyle}
      data-case={workspace.view?.id}
      hidden={!!term || nodes}
    >
      {#if workspace.view && workspace.journal}
        {#key workspace.view.id}
          <Journal
            state={workspace.view}
            options={workspace.journal}
            replaying={!!workspace.playback}
            {reading}
          />
        {/key}
      {/if}
    </div>
    {#if !nodes}{@render matches()}{/if}
  </Tabs.Content>
  <Tabs.Content value="nodes" class="flex min-h-0 flex-1 flex-col">
    {#if nodes}{@render matches()}{/if}
  </Tabs.Content>
</Tabs.Root>
