<script lang="ts">
  import { sourceGraph, type SubmittedSource } from "./source.ts";
  import type { LinkedNode } from "../semantics.ts";
  type Attachment = { alt: string; src: string; ready: boolean };
  let { submit }: { submit: (source: SubmittedSource) => void } = $props();
  let dialog: HTMLDialogElement, input: HTMLTextAreaElement;
  let attachments = $state<Attachment[]>([]);
  let pending = $derived(attachments.some((photo) => !photo.ready));
  let error = $state("");
  export function open() {
    dialog.showModal();
  }

  function remove(photo: Attachment) {
    attachments = attachments.filter((item) => item !== photo);
  }
  function failed(photo: Attachment) {
    if (!attachments.includes(photo)) return;
    remove(photo);
    error = "This image could not be opened.";
  }
  function attach(files: FileList) {
    for (const file of files) {
      const photo = $state<Attachment>({
        alt: file.name,
        src: "",
        ready: false,
      });
      attachments.push(photo);
      const reader = new FileReader();
      reader.onerror = () => failed(photo);
      reader.onload = () => {
        photo.src = reader.result as string;
      };
      if (!file.type.startsWith("image/")) failed(photo);
      else reader.readAsDataURL(file);
    }
  }
  function insert(event: Event, transfer: DataTransfer) {
    event.preventDefault();
    attach(transfer.files);
    const text = transfer.getData("text/plain");
    if (text)
      input.setRangeText(text, input.selectionStart, input.selectionEnd, "end");
  }

  function save(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const date = String(values.get("date")),
      place = String(values.get("place")).trim();
    const text = input.value;
    const photos = attachments.map(({ alt, src }) => ({ alt, src }));
    const graph = sourceGraph(
      text,
      photos.map((photo) => photo.src),
      { date, place },
    );
    if (!graph) {
      error = "Add text, a link or an image.";
      return;
    }
    submit({
      route: "#source/" + crypto.randomUUID(),
      text,
      photos,
      context: (date || "Unknown date") + " · " + (place || "Unknown place"),
      links: (graph["@graph"][0] as LinkedNode)["schema:url"] as string[],
      download: URL.createObjectURL(
        new Blob([JSON.stringify(graph, null, 2)], {
          type: "application/ld+json",
        }),
      ),
    });
    error = "";
    dialog.close();
    event.currentTarget.reset();
    attachments = [];
  }
</script>

<dialog
  bind:this={dialog}
  id="source-dialog"
  class="bg-panel text-ink border border-line rounded-lg w-[min(570px,_calc(100vw_-_32px))] max-w-none p-6 [@media(max-width:540px)]:p-4 max-h-[calc(100dvh_-_32px)]"
  aria-labelledby="source-title"
>
  <button
    class="close"
    id="source-close"
    onclick={() => dialog.close()}
    aria-label="Close"
  ></button>
  <h3 id="source-title" class="mt-0 mb-4.5 mr-8 ml-0">Add source</h3>
  <form
    id="source-form"
    onsubmit={save}
    onpaste={(event) => {
      if (event.clipboardData?.files.length) insert(event, event.clipboardData);
    }}
    ondragover={(event) => event.preventDefault()}
    ondrop={(event) => {
      if (event.dataTransfer) insert(event, event.dataTransfer);
    }}
  >
    <div class="source-editor">
      <!-- svelte-ignore a11y_autofocus (initial focus when the user opens this dialog) -->
      <textarea
        id="source-text"
        class="block w-full min-w-0 border border-line rounded-[7px] text-ink bg-paper font-body text-[16px] leading-[1.5] font-normal scheme-dark focus:outline-none focus:border-accent focus:shadow-[0_0_0_3px_color-mix(in_srgb,_var(--a)_12%,_transparent)] resize-y min-h-[132px] p-3.5 placeholder:text-muted"
        bind:this={input}
        autofocus
        aria-label="Source"
        placeholder="Paste text or a link"
        rows="3"></textarea>
      <div id="attachments" class="flex flex-wrap gap-2">
        {#each attachments as photo (photo)}
          <figure class="relative mt-2">
            <img
              src={photo.src || undefined}
              alt={photo.alt}
              class="h-20 max-w-full"
              onload={() => {
                photo.ready = true;
              }}
              onerror={() => failed(photo)}
            />
            <button
              type="button"
              class="close size-7 bg-paper"
              aria-label="Remove image"
              onclick={() => remove(photo)}
            ></button>
          </figure>
        {/each}
      </div>
      <div
        class="source-actions flex items-center justify-end gap-2.5 flex-wrap mt-4 [@media(max-width:540px)]:mt-1.5"
      >
        <details
          class="group mr-auto open:basis-full open:min-w-0 [@media(max-width:540px)]:basis-full"
        >
          <summary
            class="cursor-pointer text-muted w-fit font-body text-[14px] leading-[1.5] font-normal m-0 py-2 px-0 hover:text-ink focus-visible:text-ink group-open:text-ink"
          >
            Time and place
          </summary>
          <div
            class="context-fields grid gap-3 grid-cols-[1.2fr_1fr] pt-1 pb-3 px-0 [@media(max-width:540px)]:grid-cols-1"
          >
            <label class="grid gap-1.5 min-w-0 text-muted text-[13px]">
              Time
              <input
                class="block w-full min-w-0 border border-line rounded-[7px] text-ink bg-paper font-body text-[16px] leading-[1.5] font-normal scheme-dark focus:outline-none focus:border-accent focus:shadow-[0_0_0_3px_color-mix(in_srgb,_var(--a)_12%,_transparent)] py-[9px] px-2.5 h-11"
                id="source-date"
                name="date"
                type="datetime-local"
              />
            </label><label class="grid gap-1.5 min-w-0 text-muted text-[13px]">
              Place <input
                class="block w-full min-w-0 border border-line rounded-[7px] text-ink bg-paper font-body text-[16px] leading-[1.5] font-normal scheme-dark focus:outline-none focus:border-accent focus:shadow-[0_0_0_3px_color-mix(in_srgb,_var(--a)_12%,_transparent)] py-[9px] px-2.5 h-11"
                id="source-place"
                name="place"
              />
            </label>
          </div>
        </details>

        <label
          class="attach relative cursor-pointer rounded-md border border-line bg-paper focus-within:[outline:var(--focus-ring)] hover:bg-[color-mix(in_srgb,var(--ink)_10%,var(--panel))] font-body text-[14px] leading-[1.4] font-normal py-[9px] px-[13px]"
        >
          Add images<input
            id="source-images"
            class="absolute inset-0 size-full cursor-pointer opacity-0"
            onchange={(event) => {
              const picker = event.currentTarget;
              if (picker.files) attach(picker.files);
              picker.value = "";
            }}
            type="file"
            multiple
            accept="image/*"
          />
        </label>
        <button
          class="bg-accent text-paper font-body text-[14px] leading-[1.4] font-normal py-[9px] px-[13px]"
          id="add-source"
          disabled={pending}
        >
          Add source
        </button>
      </div>
    </div>
    <p id="source-error" role="alert" class="text-accent">{error}</p>
  </form>
</dialog>
