<script lang="ts">
  import { workbenchControls } from "./graph-state.svelte.ts";
  import { labels } from "./labels.svelte.ts";
  import { icon } from "../web/icons.ts";
  import type { Snippet } from "svelte";
  let {
    references,
    live,
    copyText,
    title,
    verdict,
    content,
    replay,
  }: {
    references?: Snippet<[string[]]>;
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
  {@attach workbenchControls.attached}
  id="report"
  aria-labelledby="report-title"
  lang={replay?.language}
  class={[
    "max-h-[85dvh] p-0 overflow-hidden w-[min(94vw,_600px)] max-w-none shadow-[0_12px_60px_#0006] backdrop:bg-transparent",
    replay && "wrap-anywhere",
  ]}
>
  <div
    class="report-sheet relative overflow-auto max-h-[84dvh] pt-6.5 pb-0 px-6 flex-1 min-w-0 [@media(max-width:760px)]:pt-5.5 [@media(max-width:760px)]:px-3.5"
    bind:this={sheet}
  >
    <button
      class="close"
      id="close-report"
      aria-label={labels.t("Close report")}
      onclick={replay?.close ?? close}
    ></button>
    {#if replay}{@render replay.content()}{:else if live}<h3
        class="py-0 px-6 text-[clamp(21px,3vw,28px)] text-center wrap-anywhere"
        id="report-title"
      >
        {title}
      </h3>
      <div id="report-content">{@render content?.()}</div>{:else}
      <h3 id="report-title">The Springfield pet rumour</h3>
      <small>September 2024</small>
      <p>
        <b>Baseless.</b> Springfield officials received no credible reports supporting
        the allegation.
      </p>
      <div id="verification">{@render references?.(["city", "police"])}</div>
      <p>
        A widely shared video showed an incident in Canton, Ohio. It provides no
        evidence for the claim about Springfield.
      </p>
      <div id="trail">{@render references?.(["article", "video"])}</div>
    {/if}
    <div
      class="report-actions flex items-center justify-between sticky bottom-0 bg-panel pt-2.5 pb-2 px-0 mt-2 gap-1.5 border-t border-t-line"
    >
      <button
        class={["flex-none", { control: live }]}
        id="dismiss-report"
        onclick={replay?.close ?? close}
      >
        {replay?.dismissLabel ?? labels.t("Dismiss")}
      </button><span id="copy-status" class="text-[12px]" role="status">
        {replay?.copyStatus ?? status}
      </span><button
        class={[
          "flex-none",
          live ? "control" : "bg-accent text-paper font-semibold",
        ]}
        id="copy-report"
        onclick={replay?.copy ?? copy}
      >
        {#if live}{@html icon("copy")}{/if}{replay?.copyLabel ??
          labels.t("Copy report")}
      </button>
    </div>
  </div>
</dialog>
