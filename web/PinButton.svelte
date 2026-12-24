<script lang="ts">
  import { icon } from "./icons.ts";
  import { showTooltip } from "./costs.ts";
  let { label, pin }: { label: string; pin: () => void } = $props();
  let button: HTMLButtonElement;
  let tip: HTMLElement;
  const show = () => showTooltip(button, tip);
  const hide = () => tip.hidePopover();
  function escape(event: KeyboardEvent) {
    if (event.key === "Escape" && tip.matches(":popover-open")) {
      event.preventDefault();
      event.stopPropagation();
      hide();
    }
  }
</script>

<button
  type="button"
  aria-label={label}
  class="leading-none [&>svg]:size-4.5"
  data-pin
  bind:this={button}
  onfocus={show}
  onpointerenter={show}
  onblur={hide}
  onpointerleave={hide}
  onkeydown={escape}
  onclick={() => {
    hide();
    pin();
  }}
>
  {@html icon("pin")}
  <span
    class="floating-card pin-tip pointer-events-none w-fit max-w-[min(32ch,90vw)] p-3"
    popover="manual"
    role="tooltip"
    bind:this={tip}
  >
    {label}
  </span>
</button>
