<script lang="ts">
  import { flushSync } from "svelte";
  import type { Archive } from "./archive.ts";
  import type { Translate } from "./step-text.ts";
  import { linkFor, shareCode } from "./share.ts";

  let { archive, t }: { archive: Archive | null; t: Translate } = $props();
  let dialog: HTMLDialogElement;
  let field: HTMLTextAreaElement;
  let value = $state("");
  let links = $state.raw<{ code: string; link: string }>();
  let copied = $state(false);

  export async function open() {
    const shown = archive;
    if (!shown) return;
    const code = await shareCode(shown);
    if (shown !== archive) return;
    links = {
      code,
      link: linkFor(code, "https://noah-art3mis.github.io/armillary/"),
    };
    value = code;
    copied = false;
    if (!dialog.open) dialog.showModal();
  }

  export function close() {
    dialog.close();
  }

  async function copy(kind: "code" | "link") {
    if (!links) return;
    const shown = links;
    const text = shown[kind];
    flushSync(() => {
      value = text;
    });
    field.select();
    copied = false;
    try {
      await navigator.clipboard.writeText(text);
      if (links === shown && dialog.open) copied = true;
    } catch {
      if (links !== shown || !dialog.open) return;
      field.focus();
      field.select();
    }
  }
</script>

<dialog id="sharing" aria-labelledby="sharing-title" bind:this={dialog}>
  <form method="dialog">
    <h3 id="sharing-title">{t("Share")}</h3>
    <p>
      {t(
        "Anyone with the link can read the entire investigation, including searches and notes.",
      )}
    </p>
    <textarea
      readonly
      id="share-value"
      aria-labelledby="sharing-title"
      {value}
      bind:this={field}></textarea>
    <output>{copied ? t("Copied") : ""}</output>
    <div>
      <button value="close">{t("Dismiss")}</button>
      <button type="button" id="copy-code" onclick={() => copy("code")}>
        {t("Copy code")}
      </button>
      <button type="button" id="copy-link" onclick={() => copy("link")}>
        {t("Copy link")}
      </button>
    </div>
  </form>
</dialog>
