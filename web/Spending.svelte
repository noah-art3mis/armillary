<script lang="ts">
  import { workspace } from "./workspace.svelte.ts";
  import { costControl } from "./sheet-controls.ts";
  import { showTooltip } from "./costs.ts";
  let trigger: HTMLButtonElement;
  let panel: HTMLDivElement;
  function show() {
    showTooltip(trigger, panel);
  }
  function hide() {
    panel.hidePopover();
  }
  $effect(() => {
    workspace.billing;
    if (panel.matches(":popover-open")) show();
  });
</script>

<svelte:window onresize={hide} />
<svelte:document
  onkeydowncapture={(e) => {
    if (e.key === "Escape" && panel.matches(":popover-open")) {
      e.stopImmediatePropagation();
      hide();
    }
  }}
  onpointerdown={(e) => {
    if (
      !trigger.contains(e.target as Node) &&
      !panel.contains(e.target as Node)
    )
      hide();
  }}
/>
<button
  bind:this={trigger}
  hidden={!workspace.spending}
  id="spent"
  class={[costControl, "cursor-help max-[960px]:max-w-[30vw]"]}
  aria-describedby="cost-details"
  onfocus={show}
  onclick={show}
  onblur={hide}
  onpointerenter={(e) => {
    if (e.pointerType !== "touch") show();
  }}
  onpointerleave={(e) => {
    if (e.pointerType !== "touch" && !panel.contains(e.relatedTarget as Node))
      hide();
  }}
>
  {workspace.spending}
</button>
<div
  bind:this={panel}
  onpointerleave={hide}
  popover="manual"
  id="cost-details"
  class="floating-card"
  role="tooltip"
>
  {#if workspace.billing}
    {#each [workspace.billing.config, workspace.billing.charges] as rows}
      <dl
        class="grid grid-cols-[auto_minmax(0,1fr)] gap-y-2 gap-x-3 not-first:mt-3 not-first:pt-3 not-first:border-t not-first:border-line"
      >
        {#each rows as [name, value]}<dt
            class="text-muted [dl:last-of-type_&:last-of-type]:text-ink"
          >
            {name}
          </dt>
          <dd class="text-right tabular-nums wrap-anywhere">
            {value}
          </dd>{/each}
      </dl>
    {/each}
    {#each workspace.billing.notes as note}<small>{note}</small>{/each}
  {/if}
</div>
