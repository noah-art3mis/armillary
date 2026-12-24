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
  <div class="pin-bar">
    <button
      type="button"
      class="control compact"
      data-move
      aria-label={content.t("Move card")}
      title={content.t("Move card")}
    >
      ⠿ {content.description}
    </button>
    <button
      type="button"
      class="close"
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
