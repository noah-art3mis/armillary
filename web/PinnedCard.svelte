<script lang="ts">
  import type { InspectorProps } from "./inspector.ts";
  import Inspector from "./Inspector.svelte";
  let { close }: { close: () => void } = $props();
  let content = $state.raw<InspectorProps>();
  export function update(next: InspectorProps) {
    content = next;
  }
</script>

{#if content}
  <div
    class="pin-bar flex items-center sticky -top-3 -mt-3 mb-2 -mx-3 p-1 border-b border-line bg-panel z-1"
  >
    <button
      type="button"
      class="control compact flex-1 min-w-0 justify-start cursor-grab active:cursor-grabbing touch-none select-none border-transparent bg-none bg-transparent text-muted font-mono overflow-hidden whitespace-nowrap"
      data-move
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
    {#key content}
      <Inspector {...content} pinned />
    {/key}
  </div>
{/if}
