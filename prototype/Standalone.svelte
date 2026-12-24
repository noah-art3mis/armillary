<script lang="ts">
  import Header from "../ui/Header.svelte";
  import GraphWorkspace from "../ui/GraphWorkspace.svelte";
  import Methodology from "../ui/Methodology.svelte";
  import Overlays from "../ui/Overlays.svelte";
  import Start from "./Start.svelte";
</script>

<main id="workbench">
  <Header /><Start /><GraphWorkspace />
  <section hidden id="custom-source" class="mx-auto max-w-3xl p-6">
    <div class="flex flex-wrap items-center gap-4">
      <h2>Source · S1</h2>
      <small id="source-context"></small>
    </div>
    <p id="source-copy" class="my-5 whitespace-pre-wrap"></p>
    <div id="source-links" class="grid gap-2"></div>
    <div id="source-photos" class="my-4 grid gap-2"></div>
    <p>
      This source stays in this tab. Armillary won’t open links, read text from
      images or check it automatically.
    </p>
    <a id="source-download" download="source.jsonld">Download source</a>
  </section>
</main>
<Methodology /><Overlays live={false} />
