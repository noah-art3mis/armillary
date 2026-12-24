<script lang="ts">
  import type { Snippet } from "svelte";
  let {
    before,
    after,
    visible,
    error,
    fromFile,
    fromCode,
  }: {
    before?: Snippet;
    after?: Snippet;
    visible: boolean;
    error: string;
    fromFile: (file: File) => Promise<boolean>;
    fromCode: (code: string) => Promise<boolean>;
  } = $props();
  let file: HTMLInputElement;
  let code = $state("");
</script>

<section
  id="start"
  class="canvas min-h-[calc(100dvh_-_68px)] grid place-items-center"
  hidden={!visible}
>
  <div class="flex flex-col items-center gap-3">
    {@render before?.()}
    <button type="button" id="open-json" onclick={() => file.click()}>
      Open JSON
    </button>
    <input
      type="file"
      id="archive-file"
      accept=".json,application/json"
      hidden
      bind:this={file}
      onchangecapture={(event) => {
        const input = event.currentTarget;
        const chosen = input.files?.[0];
        if (!chosen) return;
        input.value = "";
        void fromFile(chosen);
      }}
    />
    <details id="code-import">
      <summary id="paste-code">Paste code</summary>
      <form
        onsubmit={async (event) => {
          event.preventDefault();
          const submitted = code;
          if ((await fromCode(submitted)) && submitted === code) code = "";
        }}
      >
        <textarea
          id="import-code"
          required
          aria-label="Paste an Armillary code or link"
          placeholder="Paste an Armillary code or link"
          spellcheck="false"
          bind:value={code}></textarea>
        <button id="read-code">Open investigation</button>
      </form>
    </details>
    <p role="alert" id="import-error">{error}</p>
    {@render after?.()}
  </div>
</section>
