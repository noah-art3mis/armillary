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

<dialog bind:this={dialog} id="source-dialog" aria-labelledby="source-title">
  <button
    class="close"
    id="source-close"
    onclick={() => dialog.close()}
    aria-label="Close"
  ></button>
  <h3 id="source-title">Add source</h3>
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
      <div class="source-actions">
        <details>
          <summary>Time and place</summary>
          <div class="context-fields">
            <label>
              Time
              <input id="source-date" name="date" type="datetime-local" />
            </label><label>
              Place <input id="source-place" name="place" />
            </label>
          </div>
        </details>

        <label
          class="attach relative cursor-pointer rounded-md border border-line bg-paper px-3.5 py-2.5"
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
        <button id="add-source" disabled={pending}>Add source</button>
      </div>
    </div>
    <p id="source-error" role="alert" class="text-accent">{error}</p>
  </form>
</dialog>
