<script lang="ts">
  import { labels } from "./labels.svelte.ts";
  import { icon } from "../web/icons.ts";
  import type { Snippet } from "svelte";
  let {
    live,
    copyText,
    title,
    verdict,
    content,
    replay,
  }: {
    live: boolean;
    copyText?: () => string;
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

  let dialog: HTMLDialogElement, sheet: HTMLDivElement;
  let status = $state("");
  let revision = 0;
  export function open() {
    revision++;
    status = "";
    document.getElementById("menu")?.hidePopover();
    dialog.showModal();
    sheet.scrollTop = 0;
  }
  function close() {
    dialog.close();
  }
  function backdrop(event: MouseEvent) {
    if (replay || event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (
      live ||
      event.clientX < r.left ||
      event.clientX > r.right ||
      event.clientY < r.top ||
      event.clientY > r.bottom
    )
      close();
  }
  async function copy() {
    const owner = revision;
    const text =
      copyText?.() ??
      Array.from(
        sheet.querySelectorAll("h3, blockquote, small, p"),
        (el) => el.textContent,
      ).join("\n\n");
    let outcome;
    try {
      await navigator.clipboard.writeText(text);
      outcome = labels.t("Copied");
    } catch {
      outcome = live
        ? labels.t("Copy failed. Select the report text to copy it manually.")
        : "Couldn’t copy. Select and copy the report text manually.";
    }
    if (dialog.open && revision === owner) status = outcome;
  }
</script>

<dialog
  bind:this={dialog}
  onclick={backdrop}
  data-verdict={verdict}
  id="report"
  aria-labelledby="report-title"
  lang={replay?.language}
  class={{ "wrap-anywhere": !!replay }}
>
  <div class="report-sheet" bind:this={sheet}>
    <button
      class="close"
      id="close-report"
      aria-label={labels.t("Close report")}
      onclick={replay?.close ?? close}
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
        onclick={replay?.close ?? close}
      >
        {replay?.dismissLabel ?? labels.t("Dismiss")}
      </button><span id="copy-status" role="status">
        {replay?.copyStatus ?? status}
      </span><button
        class={{ control: live }}
        id="copy-report"
        onclick={replay?.copy ?? copy}
      >
        {#if live}{@html icon("copy")}{/if}{replay?.copyLabel ??
          labels.t("Copy report")}
      </button>
    </div>
  </div>
</dialog>
