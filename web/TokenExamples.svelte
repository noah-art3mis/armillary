<script lang="ts">
  import { graphCard } from "../prototype/graph.ts";
  import type { InvestigationEvent } from "../domain/events.ts";
  import { mapEvents } from "./events.ts";
  import Journal from "./Journal.svelte";
  import type { LogState } from "./journal.ts";
  import { examples, type RenderInspector } from "./token-examples.ts";

  let { renderInspector }: { renderInspector: RenderInspector } = $props();
  const records = mapEvents(examples, new Set(["claim", "question"]));
  const layoutBar = document.querySelector(
    "#example [data-layout]",
  )!.parentElement!;
  const layoutButtons = Array.from(
    layoutBar.querySelectorAll<HTMLButtonElement>(":scope > button"),
    (button) => ({
      labelMarkup: button.innerHTML,
      layout: button.dataset.layout!,
      className: button.className,
    }),
  );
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

  function attachCard(event: InvestigationEvent) {
    return (host: HTMLElement) => {
      const card = graphCard(records[event.id]);
      card.dataset.type = event.type;
      card.onclick = () => open(event.id);
      host.append(card);
      return () => card.remove();
    };
  }
  const logState: LogState = {
    id: "sample",
    events: examples.filter((e) =>
      ["question", "search", "finding", "report"].includes(e.id),
    ),
    status: "done",
  };
  function chip(id: string, text?: string) {
    const item = records[id];
    const button = document.createElement("button");
    button.className = text ? "chip" : "chip citation";
    button.dataset.number = item.code;
    button.innerHTML = item.icon();
    button.append(text || item.code);
    button.onclick = () => open(id);
    return button;
  }
</script>

<section class="token-examples">
  <h3>Investigation cards</h3>
  <div class="graph-controls">
    <div class={layoutBar.className}>
      {#each layoutButtons as button (button.layout)}
        <button
          class={button.className}
          data-layout={button.layout}
          aria-pressed={view === button.layout}
          onclick={() => (view = button.layout)}
        >
          {@html button.labelMarkup}
        </button>
      {/each}
    </div>
  </div>
  <div class="map" data-view={view}>
    {#each examples as event (event.id)}
      <div class="contents" {@attach attachCard(event)}></div>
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
  <h3>Investigation log</h3>
  <div class="token-log" data-case={logState.id}>
    <Journal
      state={logState}
      options={{ chip, citation: chip, openReport: () => open("report") }}
      expanded={new Set()}
    />
  </div>
</section>
