<script lang="ts">
  import type { Snippet } from "svelte";
  import type { Journal } from "./journal.svelte.ts";
  import type { Index } from "./drawers.ts";
  import NodeIndex from "./NodeIndex.svelte";
  let {
    state,
    cards,
    select,
    selected,
    logLabel = "Log",
    nodesLabel = "Nodes",
    children,
  }: {
    state: Journal;
    cards: Index;
    select: (id: string) => void;
    selected?: string | null;
    logLabel?: string;
    nodesLabel?: string;
    children: Snippet;
  } = $props();
  const tabs = ["log", "nodes"] as const;
  function navigate(event: KeyboardEvent) {
    const next = (
      {
        Home: "log",
        End: "nodes",
        ArrowLeft: state.tab === "nodes" ? "log" : "nodes",
        ArrowRight: state.tab === "nodes" ? "log" : "nodes",
      } as const
    )[event.key];
    if (!next) return;
    event.preventDefault();
    state.tab = next;
    document.getElementById(next + "-tab")!.focus();
  }
</script>

<div
  id="journal-tabs"
  role="tablist"
  aria-labelledby="notes-title"
  class="flex flex-none mt-0 mb-3 mx-4 p-1 gap-1 bg-paper rounded-lg"
>
  {#each tabs as tab (tab)}<button
      role="tab"
      id={tab + "-tab"}
      aria-selected={state.tab === tab}
      tabindex={state.tab === tab ? 0 : -1}
      aria-controls={tab === "log" ? "log-panel" : "node-index"}
      onclick={() => (state.tab = tab)}
      onkeydown={navigate}
      class="flex-1 min-h-8.5 py-[7px] px-2.5 font-body text-[14px] leading-[normal] font-medium text-muted bg-transparent border-0 shadow-none rounded-md aria-selected:bg-[color-mix(in_srgb,_var(--a)_13%,_var(--paper))] aria-selected:text-accent aria-[selected=false]:hover:bg-panel aria-[selected=false]:hover:text-ink focus-visible:outline-(--focus-ring) focus-visible:outline-offset-[1px]"
    >
      {tab === "log" ? logLabel : nodesLabel}
    </button>{/each}
</div>
<div
  id="log-panel"
  role="tabpanel"
  aria-labelledby="log-tab"
  hidden={state.tab !== "log"}
  class="[&:not([hidden])]:flex flex-auto flex-col min-h-0"
>
  <div
    id="conversation"
    class="overflow-auto overscroll-contain border-t border-line text-[14px]"
  >
    {@render children()}
  </div>
</div>
<div
  id="node-index"
  class="overflow-auto overscroll-contain border-t border-line text-[14px] pt-0 pb-3 px-2.5"
  role="tabpanel"
  aria-labelledby="nodes-tab"
  hidden={state.tab !== "nodes"}
>
  <NodeIndex source={cards} {selected} {select} members={state.members} />
</div>
