<script lang="ts">
  import { labels } from "./labels.svelte.ts";
  import CitationPreview from "./CitationPreview.svelte";
  import MethodLinks from "../prototype/MethodLinks.svelte";
  import { methodState } from "./method-state.svelte.ts";
  import type { Snippet } from "svelte";
  let {
    live,

    title,
    relationships,
  }: {
    live: boolean;

    title?: string;
    relationships?: Snippet;
  } = $props();
</script>

{#if !live}<CitationPreview {live} />{/if}
<dialog
  id="relations"
  class="bg-panel text-ink border border-line rounded-lg w-[min(92vw,550px)]"
  aria-labelledby="relations-title"
>
  <button
    aria-label={labels.t("Close connections")}
    class="close"
    id="close-relations"
    onclick={(e) => e.currentTarget.closest("dialog")!.close()}
  ></button>
  <h3 id="relations-title" class="block pr-9 mt-1.5 mb-5 mx-0">
    {methodState.visible ? methodState.item?.label : title}
  </h3>
  <div
    id="relationships"
    class={[
      "[&_h4]:font-mono [&_h4]:text-[12px]/[normal] [&_h4]:font-normal [&_h4]:text-accent [&_h4]:mt-4.5 [&_h4]:mb-1.5 [&_p]:mb-2",
      live &&
        "wrap-anywhere [&_small]:block [&_small]:text-muted [&_small]:mt-3.5 [&_button]:max-w-full [&_button]:whitespace-normal [&_button]:text-left",
    ]}
  >
    {#if methodState.visible && methodState.links}<MethodLinks
        {...methodState.links}
        withKinds
      />{:else}{@render relationships?.()}{/if}
  </div>
</dialog>
