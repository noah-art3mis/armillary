<script lang="ts">
  import { methodState as method } from "./method-state.svelte.ts";
  import MethodReader from "../prototype/MethodReader.svelte";
  import MethodLinks from "../prototype/MethodLinks.svelte";
  import LayoutButtons from "./LayoutButtons.svelte";
  import CameraControls from "./CameraControls.svelte";
  import { labels } from "./labels.svelte.ts";
  import { flushSync, untrack } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import { element } from "../web/elements.ts";
  import { graph } from "../prototype/graph.ts";
  import { bindPopover, hidePreview } from "../prototype/preview.ts";
  import { readMethodology } from "../prototype/methodology.ts";
  import MethodOutline from "../prototype/MethodOutline.svelte";

  let {
    visible,
    live = false,
    back = "#start",
    inspector,
  }: {
    inspector?: import("svelte").Snippet;
    back?: string;
    live?: boolean;
    visible: boolean;
  } = $props();

  const controls = method.controls;
  const { title, root, records, children, related, branch } = readMethodology(
    typeof document === "undefined"
      ? undefined
      : element<HTMLTemplateElement>("method-data"),
  );
  const narrow = new MediaQuery("(max-width: 850px)");
  const first = children(root)[0];
  const initial = narrow.current ? children(first)[0] : first;
  const active = $derived(method.active ?? initial);
  const topics = $derived(branch(active));
  let outline: HTMLElement;
  let canvas: ReturnType<typeof graph> | undefined;
  let revision = $state(0);

  function follow(id: string) {
    element<HTMLDialogElement>("relations").close();
    if (!topics[id]) method.active = id;
    inspect(id);
  }

  function inspect(id: string) {
    hidePreview();
    flushSync(() => (method.selected = id));
    canvas?.select(id);
    element("detail").scrollTop = 0;
    element("inspector").focus({ preventScroll: true });
  }

  function close() {
    hidePreview();
    const prior = method.selected;
    method.selected = undefined;
    canvas?.select(null);
    if (prior)
      document.getElementById("node-" + prior)?.focus({ preventScroll: true });
  }

  function choose(id: string) {
    if (outline.matches(":popover-open")) outline.hidePopover();
    close();
    method.active = id;
  }

  function escape(e: KeyboardEvent) {
    if (
      e.key !== "Escape" ||
      document.querySelector(":modal") ||
      outline.matches(":popover-open")
    )
      return;
    e.stopImmediatePropagation();
    if (element("citation-preview").matches(":popover-open")) hidePreview();
    else close();
  }

  $effect(() => {
    method.visible = visible;
    if (!visible) {
      method.selected = method.preview = undefined;
      return;
    }
    const dialog = element<HTMLDialogElement>("relations");
    const nav = outline;
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("keydown", escape, true);
      if (nav.matches(":popover-open")) nav.hidePopover();
      dialog.close();
    };
  });

  $effect(() => {
    const id = method.selected;
    method.item = id ? records[id] : undefined;
    method.links = id
      ? { ids: related(id), records, select: follow }
      : undefined;
  });

  function bindGraph(map: HTMLElement) {
    const cards = topics;
    // Hot replacement of a card invalidates its geometry and pointer handlers.
    revision;
    return untrack(() => {
      const current = graph(map, inspect, close, cards, {
        controls,
        redraw: () => revision++,
      });
      canvas = current;
      if (method.selected) current.select(method.selected);
      for (const id of Object.keys(cards))
        bindPopover(element("node-" + id), () => {
          if (method.item || current.captured) return;
          flushSync(() => (method.preview = cards[id]));
          return true;
        });
      const popover = element("citation-preview");
      return () => {
        popover.hidePopover();
        current.destroy();
        canvas = undefined;
      };
    });
  }
</script>

<main
  id="methodology"
  class="py-5 px-[clamp(14px,_3vw,_52px)] max-w-[1800px] m-auto"
  hidden={!visible}
>
  <a class="text-[14px]" href={back}>← Back to investigation</a>
  <button
    id="method-toggle"
    popovertarget="method-outline"
    class={[
      "quiet hidden [@media(max-width:850px)]:block [@media(max-width:850px)]:float-right",
      !live &&
        "[@media(max-width:850px)]:py-1 [@media(max-width:850px)]:px-2 [@media(max-width:850px)]:font-mono [@media(max-width:850px)]:text-[12px] [@media(max-width:850px)]:leading-[normal] [@media(max-width:850px)]:font-normal",
      { control: live, compact: live },
    ]}
  >
    All topics
  </button>
  <div
    class="method-heading flex items-center flex-wrap gap-2 mt-3 mb-4.5 mx-0 [@media(max-width:850px)]:clear-both [@media(max-width:850px)]:mb-3"
  >
    <h1
      class="mr-auto text-[clamp(26px,_3vw,_44px)] text-balance [@media(max-width:850px)]:w-full"
    >
      {title}
    </h1>
  </div>
  <div
    class="method-body grid grid-cols-[minmax(0,_1fr)_clamp(280px,_24vw,_360px)] gap-5 [@media(max-width:850px)]:block"
  >
    {#if visible}
      <div class="canvas left relative">
        <div
          class="graph-controls max-[761px]:gap-y-1.5 relative top-auto z-12 pointer-events-none flex flex-col gap-1 p-2 items-center justify-center"
          role="group"
          aria-label={labels.t("Graph layout")}
        >
          <LayoutButtons
            {live}
            method
            view={controls.layout}
            choose={(view) => controls.choose?.(view)}
          />
        </div>
        <div class="relative grid grid-cols-1">
          <div
            {@attach bindGraph}
            class={[
              "map row-start-1 col-start-1 relative h-[calc(100dvh_-_248px)] min-h-[450px] [@media(max-width:850px)]:min-h-[360px]",
              { panning: controls.panning, tracing: controls.tracing },
            ]}
          >
            <div class="plane absolute inset-0">
              <svg
                class="absolute inset-0 size-full overflow-visible"
                aria-hidden="true"
              ></svg>
            </div>
          </div>
          <section
            id="detail"
            hidden={!method.item}
            aria-labelledby="detail-title"
            class="z-10 bg-panel rounded-lg p-4 max-h-[min(53dvh,_480px)] overflow-auto row-start-1 col-start-1 w-[min(460px,94%)] border border-muted shadow-[0_10px_30px_#0007] max-[641px]:text-[14px]"
          >
            <button
              id="dismiss"
              class="close"
              type="button"
              aria-label={labels.t("Close")}
              onclick={close}
            ></button>
            <div
              id="inspector"
              class="outline-none"
              tabindex="-1"
              aria-live="polite"
            >
              {#if inspector}
                {@render inspector()}
              {:else if method.item && method.links}
                <MethodReader item={method.item} preview={false} />
                <MethodLinks {...method.links} />
              {/if}
            </div>
            <div class="mt-3 flex items-center gap-4">
              <button
                class={live
                  ? "control compact underline underline-offset-[3px]"
                  : "p-0 border-0 text-accent hover:text-ink bg-none bg-transparent underline underline-offset-[3px]"}
                id="connections"
                onclick={() =>
                  element<HTMLDialogElement>("relations").showModal()}
              >
                {labels.t("Connections")}
              </button>
            </div>
          </section>
        </div>
        <div
          class="method-camera flex items-center flex-wrap gap-2 justify-center p-2.5 [@media(max-width:850px)]:gap-1 [@media(max-width:850px)]:py-1.5 [@media(max-width:850px)]:px-0"
        >
          <CameraControls {controls} method />
        </div>
      </div>
    {/if}
    <nav
      bind:this={outline}
      popover={narrow.current ? "auto" : undefined}
      id="method-outline"
      class="overflow-auto overscroll-contain border-l border-line ps-3.5 pe-1 h-[max(550px,_calc(100dvh_-_148px))] backdrop:bg-[#0006] [@media(max-width:850px)]:fixed [@media(max-width:850px)]:top-0 [@media(max-width:850px)]:right-0 [@media(max-width:850px)]:bottom-0 [@media(max-width:850px)]:left-auto [@media(max-width:850px)]:m-0 [@media(max-width:850px)]:bg-panel [@media(max-width:850px)]:w-[min(340px,_90vw)] [@media(max-width:850px)]:h-dvh [@media(max-width:850px)]:ps-4 [@media(max-width:850px)]:pe-4 [@media(max-width:850px)]:py-4 [@media(max-width:850px)]:border-y-0 [@media(max-width:850px)]:border-r-0"
      aria-label="Methodology topic"
    >
      <MethodOutline {root} {records} {children} {active} {choose} />
    </nav>
  </div>
</main>
