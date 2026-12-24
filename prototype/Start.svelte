<script lang="ts">
  import SourceEditor from "./SourceEditor.svelte";
  import type { SubmittedSource } from "./source.ts";
  import ReplayImport from "../replay/ReplayImport.svelte";
  import { loadArchive, type Archive } from "../replay/archive.ts";
  import { readCode } from "../replay/share.ts";
  let error = $state("");
  let {
    submit,
    openArchive,
  }: {
    openArchive: (archive: Archive) => Promise<void>;
    submit: (source: SubmittedSource) => void;
  } = $props();
  let editor: SourceEditor;
  async function restore(load: () => Promise<Archive>, message: string) {
    let archive;
    try {
      archive = await load();
    } catch {
      error = message;
      return false;
    }
    await openArchive(archive);
    return true;
  }
</script>

<ReplayImport
  visible
  {error}
  fromFile={(file) =>
    restore(
      async () => loadArchive(JSON.parse(await file.text())),
      "Couldn’t open this investigation. Check the file and its version.",
    )}
  fromCode={(code) =>
    restore(
      () => readCode(code),
      "Invalid or incomplete code. Ask for a fresh copy or the JSON file.",
    )}
>
  {#snippet before()}<button
      id="source-toggle"
      class="flex items-center gap-2 py-3 px-4.5 text-paper bg-accent font-semibold hover:bg-[color-mix(in_srgb,var(--a)_82%,white)] focus-visible:bg-[color-mix(in_srgb,var(--a)_82%,white)]"
      onclick={() => editor.open()}
      aria-haspopup="dialog"
    >
      <svg
        class="ms-[calc((1cap_-_1em)_/_2)]"
        aria-hidden="true"
        width="18"
        height="18"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
      >
        <path d="M3 10h14M10 3v14" />
      </svg>Submit source
    </button>
  {/snippet}{#snippet after()}<a
      id="show-example"
      class="text-muted text-[14px] underline-offset-4 hover:text-ink"
      href="#springfield"
    >
      Open Springfield example
    </a>{/snippet}
</ReplayImport>
<SourceEditor bind:this={editor} {submit} />
