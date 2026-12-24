<script lang="ts">
  import { onMount } from "svelte";
  import { panels, type Pin } from "./panels.svelte.ts";
  import Inspector from "./Inspector.svelte";
  let { pin }: { pin: Pin } = $props();
  const content = $derived(pin.content);
  let card: HTMLElement;
  let move: HTMLButtonElement;
  function close() {
    panels.remove(pin.key);
  }
  function place(card: HTMLElement, x: number, y: number) {
    card.style.left =
      Math.max(0, Math.min(x, innerWidth - card.offsetWidth)) + "px";
    card.style.top =
      Math.max(0, Math.min(y, innerHeight - card.offsetHeight)) + "px";
  }
  function fit(card: HTMLElement) {
    const box = card.getBoundingClientRect();
    place(card, box.left, box.top);
  }

  onMount(() => {
    card.showPopover();
    place(card, pin.left, pin.top);
    card.scrollTop = pin.scroll;
    move.focus({ preventScroll: true });
  });
  $effect(() => {
    content;
    fit(card);
  });
  let drag: { x: number; y: number } | null;
  function grab(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0) return;
    const box = card.getBoundingClientRect();
    drag = { x: e.clientX - box.left, y: e.clientY - box.top };
    move.setPointerCapture(e.pointerId);
  }
  function dragTo(e: PointerEvent) {
    if (drag && move.hasPointerCapture(e.pointerId))
      place(card, e.clientX - drag.x, e.clientY - drag.y);
  }
  function release() {
    drag = null;
  }
  function nudge(e: KeyboardEvent) {
    const direction = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowDown: [0, 1],
      ArrowUp: [0, -1],
    }[e.key];
    if (!direction) return;
    e.preventDefault();
    const box = card.getBoundingClientRect();
    place(
      card,
      box.left + direction[0] * move.offsetHeight,
      box.top + direction[1] * move.offsetHeight,
    );
  }

  function escape(e: KeyboardEvent) {
    if (
      e.key !== "Escape" ||
      !(e.target instanceof Node && card.contains(e.target))
    )
      return;
    e.preventDefault();
    e.stopPropagation();
    close();
  }
</script>

<svelte:window onresize={() => fit(card)} />
<svelte:document onkeydowncapture={escape} />
<section
  role="group"
  aria-label={content.title}
  bind:this={card}
  popover="manual"
  class="pinned-card"
>
  <div
    class="pin-bar flex items-center sticky -top-3 -mt-3 mb-2 -mx-3 p-1 border-b border-line bg-panel z-1"
  >
    <button
      type="button"
      class="control compact flex-1 min-w-0 justify-start cursor-grab active:cursor-grabbing touch-none select-none border-transparent bg-none bg-transparent text-muted font-mono overflow-hidden whitespace-nowrap"
      data-move
      bind:this={move}
      onpointerdown={grab}
      onpointermove={dragTo}
      onlostpointercapture={release}
      onkeydown={nudge}
      aria-label={content.t("Move card")}
      title={content.t("Move card")}
    >
      ⠿ {content.description}
    </button>
    <button
      type="button"
      class="close static flex-none"
      aria-label={content.t("Close")}
      onclick={close}
    ></button>
  </div>
  <div class="token-inspector">
    <Inspector {...content} pinned />
  </div>
</section>
