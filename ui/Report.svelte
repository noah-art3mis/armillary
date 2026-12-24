<script lang="ts">
  import { icon } from "../web/icons.ts";
  import type { Snippet } from "svelte";
  let {
    live,
    title,
    verdict,
    content,
  }: { live: boolean; title?: string; verdict?: string; content?: Snippet } =
    $props();
</script>

<dialog data-verdict={verdict} id="report" aria-labelledby="report-title">
  <div class="report-sheet">
    <button class="close" id="close-report" aria-label="Close report"></button>
    {#if live}<h3 id="report-title">{title}</h3>
      <div id="report-content">{@render content?.()}</div>{:else}
      <h3 id="report-title">The Springfield pet rumour</h3>
      <small>September 2024</small>
      <p>
        <b>Baseless.</b> Springfield officials received no credible reports supporting
        the allegation.
      </p>
      <div id="verification"></div>
      <p>
        A widely shared video showed an incident in Canton, Ohio. It provides no
        evidence for the claim about Springfield.
      </p>
      <div id="trail"></div>
    {/if}
    <div class="report-actions">
      <button class={{ control: live }} id="dismiss-report">
        Dismiss
      </button><span id="copy-status" role="status"></span><button
        class={{ control: live }}
        id="copy-report"
      >
        {#if live}{@html icon("copy")}{/if}Copy report
      </button>
    </div>
  </div>
</dialog>
