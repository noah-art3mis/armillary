<script lang="ts">
  import type { Snippet } from "svelte";
  import type { ArchiveImports } from "./imports.svelte.ts";
  let {
    before,
    after,
    visible,
    imports,
  }: {
    before?: Snippet;
    after?: Snippet;
    visible: boolean;
    imports: ArchiveImports;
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
        void imports.fromFile(chosen);
      }}
    />
    <details
      id="code-import"
      class="max-w-[min(88vw,_430px)] text-center open:w-[min(88vw,_430px)]"
    >
      <summary id="paste-code" class="text-accent cursor-pointer">
        Paste code
      </summary>
      <form
        onsubmit={async (event) => {
          event.preventDefault();
          const submitted = code;
          if ((await imports.fromCode(submitted)) && submitted === code)
            code = "";
        }}
      >
        <textarea
          id="import-code"
          class="block border border-line rounded-lg w-full p-2.5 font-mono text-[13px] leading-[1.5] font-normal my-4 resize-y"
          required
          aria-label="Paste an Armillary code or link"
          placeholder="Paste an Armillary code or link"
          spellcheck="false"
          bind:value={code}></textarea>
        <button id="read-code" class="text-accent cursor-pointer">
          Open investigation
        </button>
      </form>
    </details>
    <p
      role="alert"
      id="import-error"
      class="max-w-[min(88vw,_430px)] text-center empty:hidden"
    >
      {imports.error}
    </p>
    {@render after?.()}
  </div>
</section>
