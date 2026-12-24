<script lang="ts">
  import { labels } from "./labels.svelte.ts";
  let { live = false }: { live?: boolean } = $props();
</script>

<main id="methodology" hidden>
  <a href="#start">← Back to investigation</a>
  <button
    id="method-toggle"
    popovertarget="method-outline"
    class={["quiet", { control: live, compact: live }]}
  >
    All topics
  </button>
  <div class="method-heading">
    <!-- svelte-ignore a11y_missing_content (populated from the active document before display) -->
    <h1></h1>
  </div>
  <div class="method-body">
    <div class="canvas left">
      <div
        class="graph-controls flex items-center justify-center"
        role="group"
        aria-label={labels.t("Graph layout")}
      >
        <div class="control-row method-switch"></div>
      </div>
      <div class="relative">
        <div class="map relative">
          <div class="plane absolute inset-0">
            <svg class="absolute inset-0 size-full" aria-hidden="true"></svg>
          </div>
        </div>
      </div>
      <div class="method-camera"></div>
    </div>
    <nav id="method-outline" aria-label="Methodology topic"></nav>
  </div>
</main>
