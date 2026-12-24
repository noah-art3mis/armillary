<script lang="ts">
  import SourceEditor from "./SourceEditor.svelte";
  import type { SubmittedSource } from "./source.ts";
  let { submit }: { submit: (source: SubmittedSource) => void } = $props();
  let editor: SourceEditor;
</script>

<section id="start" class="canvas">
  <div class="flex flex-col items-center gap-3">
    <button
      id="source-toggle"
      onclick={() => editor.open()}
      aria-haspopup="dialog"
    >
      <svg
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
    <button id="open-json">Open JSON</button><input
      type="file"
      id="archive-file"
      accept=".json,application/json"
      hidden
    />
    <details id="code-import">
      <summary id="paste-code">Paste code</summary>
      <form>
        <textarea
          id="import-code"
          required
          aria-label="Paste an Armillary code or link"
          placeholder="Paste an Armillary code or link"
          spellcheck="false"></textarea><button id="read-code">
          Open investigation
        </button>
      </form>
    </details>
    <p role="alert" id="import-error"></p>
    <a id="show-example" href="#springfield">Open Springfield example</a>
  </div>
</section>
<dialog id="sharing" aria-labelledby="sharing-title">
  <form method="dialog">
    <!-- svelte-ignore a11y_missing_content (populated from the active document before display) -->
    <h3 id="sharing-title"></h3>
    <p></p>
    <textarea readonly id="share-value" aria-labelledby="sharing-title"
    ></textarea><output></output>
    <div>
      <button value="close">
        Dismiss
      </button><!-- svelte-ignore a11y_consider_explicit_label (label supplied by the controller before display) -->
      <button type="button" id="copy-code"
      ></button><!-- svelte-ignore a11y_consider_explicit_label (label supplied by the controller before display) -->
      <button type="button" id="copy-link"></button>
    </div>
  </form>
</dialog>
<SourceEditor bind:this={editor} {submit} />
