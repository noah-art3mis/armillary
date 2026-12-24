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

  import { caseTab, caseQuery, excerptStyle } from "./sheet-controls.ts";
  import Excerpt from "./Excerpt.svelte";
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
  const reading = new SvelteSet<string>();
  let query = $state("");
  const open = $derived(workspace.notesOpen);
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
  <Excerpt {t} {reading} id={item.id} row>
    <button
      type="button"
      class="chip case-match grid gap-[3px] text-left whitespace-normal wrap-anywhere flex-none h-auto w-full p-0 m-0 border-0 font-body text-[14px]/[1.45] font-normal"
      data-node={item.id}
      aria-pressed={selected === item.id}
      onclick={() => choose(item)}
    >
      <small class="text-[13px] text-(--muted)">
        {[item.code, nodes ? item.status : item.kind]
          .filter(Boolean)
          .join(" · ")}
      </small>
      <span
        class={[
          excerptStyle,
          "[font:inherit] text-ink *:text-[inherit] *:block",
        ]}
      >
        {#if item.update}<span class="text-(--muted)">
            {item.title}
          </span>{:else}<strong class="text-accent">{item.title}</strong>{/if}
        {#if item.detail && item.detail !== item.title}<span
            class="text-(--muted)"
          >
            {item.detail}
          </span>{/if}
      </span>
    </button>
  </Excerpt>
{/snippet}

{#snippet matches()}
  {#if results}
    {#key tab + term}
      <div
        data-nodes={nodes || undefined}
        class="case-results min-w-0 overflow-x-hidden wrap-anywhere flex min-h-0 flex-1 flex-col overflow-auto px-3.5 [scrollbar-width:thin]"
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
                class="flex items-center gap-2 cursor-pointer font-body text-[11px]/[1.4] font-medium text-muted uppercase tracking-[0.08em] pt-[9px] pb-0 px-1 hover:text-accent focus-visible:text-accent"
                data-kind={name}
                onclick={(event) => {
                  if (term) return;
                  event.preventDefault();
                  if (!expanded.delete(type)) expanded.add(type);
                }}
              >
                <strong class="font-medium text-inherit">{name}</strong>
                <span class="me-auto font-mono text-inherit">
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
      class="min-w-0 overflow-x-hidden overflow-y-auto overscroll-contain border-t border-line text-[14px] wrap-anywhere flex-1 min-h-0"
      bind:this={conversation}
      data-view={workspace.logStyle}
      data-case={workspace.view?.id}
      hidden={!!term || nodes}
    >
      {#if workspace.view && workspace.journal}
        {#key workspace.view.id}
          <Journal
            list={workspace.logStyle === "list"}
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
