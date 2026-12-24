<script lang="ts">
  import { labels } from "../ui/labels.svelte.ts";
  import GraphCard from "../ui/GraphCard.svelte";
  import LayoutButtons from "../ui/LayoutButtons.svelte";
  import { mapEvents } from "./events.ts";
  import Journal from "./Journal.svelte";
  import type { LogState } from "./journal.ts";
  import { examples, type Describe } from "./token-examples.ts";

  let { describe }: { describe: Describe } = $props();
  const records = mapEvents(examples, new Set(["claim", "question"]));
  let view = $state("Pyramid");
  let dialog: HTMLDialogElement;
  import { flushSync } from "svelte";
  import Inspector from "./Inspector.svelte";
  let details = $state.raw<ReturnType<Describe>>();

  function open(id: string) {
    const event = examples.find((e) => e.id === id)!;
    flushSync(
      () =>
        (details = describe(
          event,
          records[id].code,
          examples.find((e) => e.id === event.parent),
        )),
    );
    dialog.showModal();
    dialog.scrollTop = 0;
  }

  const logState: LogState = {
    id: "sample",
    events: examples.filter((e) =>
      ["question", "search", "finding", "report"].includes(e.id),
    ),
    status: "done",
  };
  function chip(id: string) {
    const item = records[id];
    return {
      id,
      code: item.code,
      title: item.summary,
      icon: item.icon(),
      open: () => open(id),
    };
  }
</script>

<section class="grid token-examples col-span-full min-w-0">
  <h3>Investigation cards</h3>
  <div
    class="graph-controls static flex flex-row flex-wrap gap-2 p-0 justify-start z-auto"
  >
    <LayoutButtons live {view} choose={(layout) => (view = layout)} />
  </div>
  <div
    class="map grid data-[view=Pyramid]:grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] data-[view=Pyramid]:items-start gap-x-3 data-[view=Pyramid]:gap-y-3 cursor-auto overflow-visible h-auto min-h-0 touch-auto"
    data-view={view}
  >
    {#each examples as event (event.id)}
      <GraphCard
        item={records[event.id]}
        type={event.type}
        onclick={() => open(event.id)}
      />
    {/each}
  </div>
  <dialog
    class="w-[min(100%-2*var(--space-4),28rem)] p-4"
    aria-labelledby="sample-title"
    bind:this={dialog}
  >
    <button
      class="close"
      aria-label="Close example"
      onclick={() => dialog.close()}
    ></button>
    <div class="token-inspector">
      {#if details}{#key details.event.id}<Inspector
            {...details}
            titleId="sample-title"
          />{/key}{/if}
    </div>
  </dialog>
</section>
<section class="grid token-timeline min-w-0">
  <h3>{labels.t("Investigation log")}</h3>
  <div class="token-log flex-1 min-h-0 max-w-[350px]" data-case={logState.id}>
    <Journal
      state={logState}
      options={{ chip, openReport: () => open("report") }}
    />
  </div>
</section>
