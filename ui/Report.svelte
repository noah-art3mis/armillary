<script lang="ts">
  import { labels } from "./labels.svelte.ts";
  import { icon } from "../web/icons.ts";
  import type { Snippet } from "svelte";
  let {
    live,
    title,
    verdict,
    content,
    replay,
  }: {
    live: boolean;
    title?: string;
    verdict?: string;
    content?: Snippet;
    replay?: {
      content: Snippet;
      close: () => void;
      copy: () => void;
      language: string;
      dismissLabel: string;
      copyLabel: string;
      copyStatus: string;
    };
  } = $props();
</script>

<dialog
  data-verdict={verdict}
  id="report"
  aria-labelledby="report-title"
  lang={replay?.language}
  class={{ "wrap-anywhere": !!replay }}
>
  <div class="report-sheet">
    <button
      class="close"
      id="close-report"
      aria-label={labels.t("Close report")}
      onclick={replay?.close}
    ></button>
    {#if replay}{@render replay.content()}{:else if live}<h3 id="report-title">
        {title}
      </h3>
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
      <button
        class={{ control: live }}
        id="dismiss-report"
        onclick={replay?.close}
      >
        {replay?.dismissLabel ?? "Dismiss"}
      </button><span id="copy-status" role="status">
        {replay?.copyStatus ?? ""}
      </span><button
        class={{ control: live }}
        id="copy-report"
        onclick={replay?.copy}
      >
        {#if live}{@html icon("copy")}{/if}{replay?.copyLabel ?? "Copy report"}
      </button>
    </div>
  </div>
</dialog>
