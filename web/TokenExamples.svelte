<script lang="ts">
  import { labels } from "../ui/labels.svelte.ts";
  import GraphCard from "../ui/GraphCard.svelte";
  import LayoutButtons from "../ui/LayoutButtons.svelte";
  import { mapEvents } from "./events.ts";
  import Journal from "./Journal.svelte";
  import type { LogState } from "./journal.ts";
  import { examples, type RenderInspector } from "./token-examples.ts";

  let { renderInspector }: { renderInspector: RenderInspector } = $props();
  const records = mapEvents(examples, new Set(["claim", "question"]));
  let view = $state("Pyramid");
  let dialog: HTMLDialogElement;
  let body: HTMLElement;

  function open(id: string) {
    const event = examples.find((e) => e.id === id)!;
    renderInspector(
      body,
      event,
      records[id].code,
      examples.find((e) => e.id === event.parent),
    ).title.id = "sample-title";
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

<section class="token-examples">
  <h3>Investigation cards</h3>
  <div class="graph-controls">
    <LayoutButtons live {view} choose={(layout) => (view = layout)} />
  </div>
  <div class="map" data-view={view}>
    {#each examples as event (event.id)}
      <GraphCard
        item={records[event.id]}
        type={event.type}
        onclick={() => open(event.id)}
      />
    {/each}
  </div>
  <dialog aria-labelledby="sample-title" bind:this={dialog}>
    <button
      class="close"
      aria-label="Close example"
      onclick={() => dialog.close()}
    ></button>
    <div class="token-inspector" bind:this={body}></div>
  </dialog>
</section>
<section class="token-timeline">
  <h3>{labels.t("Investigation log")}</h3>
  <div class="token-log" data-case={logState.id}>
    <Journal
      state={logState}
      options={{ chip, openReport: () => open("report") }}
    />
  </div>
</section>
