<script lang="ts">
  import { metadata, type Sample } from "./benchmarks.ts";
  import type { Translate } from "./panel-search.ts";
  import { icon } from "./icons.ts";
  let {
    item,
    columns,
    t,
    openSample,
    openReference,
    showTip,
    hideTip,
  }: {
    item: Sample;
    columns: string[][];
    t: Translate;
    openSample: (item: Sample) => void;
    openReference: (item: Sample) => void;
    showTip: (
      button: HTMLButtonElement,
      title: string,
      description: string,
    ) => void;
    hideTip: () => void;
  } = $props();
  const cells = $derived(
    columns.map(([key, label]) => ({
      key,
      label: t(label),
      value: metadata(item, key, t),
    })),
  );
  function activate(
    event: MouseEvent & { currentTarget: HTMLTableRowElement },
  ) {
    if (event.target instanceof Element && event.target.closest("button"))
      return;
    const selection = window.getSelection();
    if (
      selection &&
      !selection.isCollapsed &&
      selection.containsNode(event.currentTarget, true)
    )
      return;
    const full = event.currentTarget.querySelector<HTMLButtonElement>(
      '[aria-haspopup="dialog"]',
    )!;
    full.focus({ preventScroll: true });
    hideTip();
    openReference(item);
  }
</script>

{#snippet option(
  title: string,
  description: string,
  glyph: string,
  action: (item: Sample) => void,
)}
  <button
    type="button"
    class="control compact p-0 w-(--compact-height) text-ink hover:text-accent min-[1151px]:not-first:ml-2 max-[1151px]:w-auto max-[1151px]:px-2 max-[1151px]:min-h-(--control-height)"
    aria-label={title}
    {@attach (button) => {
      button.ariaDescription = description;
    }}
    aria-haspopup={glyph === "report" ? "dialog" : undefined}
    onpointerenter={(event) => {
      if (event.pointerType !== "touch")
        showTip(event.currentTarget, title, description);
    }}
    onfocus={(event) => showTip(event.currentTarget, title, description)}
    onpointerleave={hideTip}
    onblur={hideTip}
    onclick={() => {
      hideTip();
      action(item);
    }}
  >
    {@html icon(glyph)}<span class="hidden max-[1151px]:inline">{title}</span>
  </button>
{/snippet}

<tbody class="cursor-pointer hover:bg-(--hover) max-[1151px]:block">
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_noninteractive_element_interactions (the row delegates to the native Full reference button) -->
  <tr
    class="max-[1151px]:grid max-[1151px]:grid-cols-4 max-[1151px]:py-2 max-[1151px]:border-t max-[1151px]:border-line max-[601px]:grid-cols-2"
    onclick={activate}
  >
    <td class="max-[1151px]:col-span-full">
      <small class="font-mono text-[12px]/[1.5] text-muted">
        {[item.id, item.date || t("No date cutoff")]
          .filter(Boolean)
          .join(" · ")}
      </small>
      <p class="mt-(--space-1) mb-(--space-2) text-[15px]">{item.claim}</p>
    </td>
    {#each cells as cell (cell.key)}
      <td
        class="min-[1151px]:max-[1351px]:text-[13px] max-[1151px]:before:block max-[1151px]:before:text-muted max-[1151px]:before:text-[13px] max-[1151px]:before:content-[attr(data-label)]"
        data-label={cell.label}
      >
        {#if Array.isArray(cell.value)}
          {#each cell.value as line}<div class="not-first:mt-2">
              {line}
            </div>{/each}
        {:else}{cell.value}{/if}
      </td>
    {/each}
    <td
      class="case-options whitespace-nowrap text-center max-[1151px]:col-span-full max-[1151px]:flex max-[1151px]:flex-wrap max-[1151px]:gap-2 max-[1151px]:text-left"
    >
      {@render option(
        t("Use as example"),
        t("Load this example without starting an investigation."),
        "correction",
        openSample,
      )}
      {@render option(
        t("Full reference"),
        t("View the original verdict and supporting material."),
        "report",
        openReference,
      )}
    </td>
  </tr>
</tbody>
