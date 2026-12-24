<script lang="ts">
  import Header from "../ui/Header.svelte";
  import GraphWorkspace from "../ui/GraphWorkspace.svelte";
  import Methodology from "../ui/Methodology.svelte";
  import Overlays from "../ui/Overlays.svelte";
  import Start from "./Start.svelte";
  import type { SubmittedSource } from "./source.ts";
  import type { Archive } from "../replay/archive.ts";
  let show: (archive: Archive) => Promise<void>;
  export function onArchive(handler: typeof show) {
    show = handler;
  }
  let source = $state.raw<SubmittedSource>();
  function submit(next: SubmittedSource) {
    source = next;
    location.hash = next.route;
  }
  $effect(() => {
    const url = source?.download;
    if (url) return () => URL.revokeObjectURL(url);
  });
</script>

<main id="workbench">
  <Header /><Start
    {submit}
    openArchive={(archive) => show(archive)}
  /><GraphWorkspace />
  <section
    hidden
    id="custom-source"
    data-route={source?.route}
    class="wrap-anywhere mx-auto max-w-3xl p-6"
  >
    <div class="flex flex-wrap items-center gap-4">
      <h2>Source · S1</h2>
      <small id="source-context">{source?.context ?? ""}</small>
    </div>
    <p id="source-copy" class="my-5 whitespace-pre-wrap">
      {source?.text ?? ""}
    </p>
    <div id="source-links" class="grid gap-2">
      {#each source?.links ?? [] as url (url)}<a
          href={url}
          target="_blank"
          rel="noreferrer"
        >
          {url}
        </a>{/each}
    </div>
    <div id="source-photos" class="my-4 grid gap-2">
      {#each source?.photos ?? [] as photo (photo)}<img
          src={photo.src}
          alt={photo.alt}
        />{/each}
    </div>
    <p>
      This source stays in this tab. Armillary won’t open links, read text from
      images or check it automatically.
    </p>
    <a id="source-download" href={source?.download} download="source.jsonld">
      Download source
    </a>
  </section>
</main>
<Methodology /><Overlays live={false} />
