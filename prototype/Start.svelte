<script lang="ts">
  import SourceEditor from "./SourceEditor.svelte";
  import type { SubmittedSource } from "./source.ts";
  import ReplayImport from "../replay/ReplayImport.svelte";
  import type { ArchiveImports } from "../replay/imports.svelte.ts";
  let {
    submit,
    visible,
    imports,
  }: {
    submit: (source: SubmittedSource) => void;
    visible: boolean;
    imports: ArchiveImports;
  } = $props();
  let editor: SourceEditor;
</script>

<ReplayImport {visible} {imports}>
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
