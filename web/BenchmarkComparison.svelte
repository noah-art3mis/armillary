<script lang="ts">
  import type { Comparison } from "./reference.ts";
  import type { Translate } from "./panel-search.ts";
  import ReferenceContent from "./ReferenceContent.svelte";
  let {
    loadReference,
    t,
  }: { loadReference: () => Promise<Comparison>; t: Translate } = $props();
  let request = $state.raw<Promise<Comparison>>();
</script>

<details
  ontoggle={(event) => {
    if (event.currentTarget.open) request ??= loadReference();
  }}
>
  <summary>{t("Compare with AVeriTeC")}</summary>
  {#if request}
    {#await request}
      <p>{t("Loading")}</p>
    {:then data}
      <p>Armillary · {t(data.actual)}</p>
      <p>AVeriTeC · {t(data.label)}</p>
      <ReferenceContent {data} {t} />
      <a
        href="https://fever.ai/dataset/averitec.html"
        target="_blank"
        rel="noopener noreferrer"
      >
        AVeriTeC · Schlichtkrull et al. · CC BY-NC 4.0 ↗
      </a>
    {:catch}
      <p>{t("Reference unavailable.")}</p>
    {/await}
  {/if}
</details>
