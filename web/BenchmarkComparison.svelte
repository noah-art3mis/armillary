<script lang="ts">
  import type { Comparison } from "./reference.ts";
  import type { Translate } from "./panel-search.ts";
  import ReferenceContent from "./ReferenceContent.svelte";
  import Credits from "./Credits.svelte";
  let { loadReference, t }: { loadReference: Comparison; t: Translate } =
    $props();
  let section: HTMLDetailsElement;
  let request = $state.raw<ReturnType<Comparison["load"]>>();
  let controller: AbortController | undefined;
  function cancel() {
    if (!controller) return;
    controller.abort();
    controller = undefined;
    request = undefined;
    section.open = false;
  }
  $effect(() => {
    const report = section.closest("dialog");
    report?.addEventListener("close", cancel);
    return () => {
      report?.removeEventListener("close", cancel);
      controller?.abort();
    };
  });
  function toggle() {
    if (!section.open) {
      cancel();
      return;
    }
    if (request) return;
    const owner = (controller = new AbortController());
    request = loadReference.load(owner.signal);
    request.then(
      () => {
        if (controller === owner) controller = undefined;
      },
      () => {},
    );
  }
</script>

<details bind:this={section} ontoggle={toggle}>
  <summary>
    {t(
      "Compare with " + loadReference.dataset.name,
    )}{#if loadReference.hosted}<small>
        · {t(
          loadReference.dataset.id === "factck"
            ? "Downloads from GitHub"
            : "Downloads from Hugging Face",
        )}
      </small>{/if}
  </summary>
  {#if request}
    {#await request}
      <p>{t("Loading")}</p>
    {:then data}
      <p>Armillary · {t(data.actual)}</p>
      <p>
        {loadReference.dataset.name} · {t(data.label || "No reference verdict")}
      </p>
      <ReferenceContent {data} {t} />
      <Credits dataset={loadReference.dataset} />
    {:catch}
      <p>{t("Reference unavailable.")}</p>
    {/await}
  {/if}
</details>
