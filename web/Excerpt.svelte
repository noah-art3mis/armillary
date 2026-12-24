<script lang="ts">
  import { readMore } from "./sheet-controls.ts";
  import type { Snippet } from "svelte";
  import type { Translate } from "./panel-search.ts";
  let {
    children,
    reading,
    id,
    t,
    row = false,
  }: {
    children: Snippet;
    reading?: Set<string>;
    id: string;
    t: Translate;
    row?: boolean;
  } = $props();
  let size = $state<readonly ResizeObserverSize[]>();
  let open = $derived(reading?.has(id) ?? false);
  let overflow = $state(false);

  // Measure rendered lines so wrapping follows the drawer width and font.
  function measure(toggle: HTMLButtonElement) {
    const text = toggle.parentElement!.querySelector<HTMLElement>(".excerpt")!;
    const observer = new ResizeObserver(() => {
      if (!text.clientWidth || open) return;
      text.style.setProperty("--link-space", "0px");
      const limit = parseFloat(getComputedStyle(text).maxHeight);
      overflow = Number.isFinite(limit) && text.scrollHeight > Math.ceil(limit);
      text.style.removeProperty("--link-space");
    });
    observer.observe(text);
    return () => observer.disconnect();
  }
</script>

<div
  style:--link-space={(size?.[0]?.inlineSize ?? 0) + "px"}
  class={[
    "relative min-w-0",
    row
      ? "case-row [--row-inset:var(--space-2)] py-(--row-inset) px-1 [.case-results:not([data-nodes])_&]:border-b [.case-results:not([data-nodes])_&]:border-b-line"
      : "excerpt-wrap",
    { reading: open, "has-overflow": overflow },
  ]}
>
  {@render children()}
  {#if reading}
    <button
      bind:borderBoxSize={size}
      type="button"
      class={[
        readMore,
        open
          ? "static block ml-auto"
          : row
            ? "absolute right-1 bottom-(--row-inset)"
            : "absolute right-0 bottom-0",
      ]}
      hidden={!open && !overflow}
      aria-expanded={open}
      onclick={() => {
        if (!reading.delete(id)) reading.add(id);
      }}
      {@attach measure}
    >
      {t(open ? "Show less" : "Read more")}
    </button>
  {/if}
</div>
