<script lang="ts">
  import type { Dataset } from "./benchmarks.ts";
  let { dataset }: { dataset: Dataset } = $props();
</script>

<a class="text-accent" href={dataset.url} target="_blank" rel="noreferrer">
  {dataset.credit} ↗
</a>
{#if dataset.licence}<a
    class="text-accent"
    target="_blank"
    rel="noreferrer"
    href={dataset.licence[1]}
  >
    {dataset.licence[0]}
  </a>{/if}
