<script lang="ts">
  import { labels } from "../ui/labels.svelte.ts";
  import { publicCollection } from "./public-benchmarks.ts";
  import type { Sample, BenchmarkSession } from "./benchmarks.ts";
  import type { Reference } from "./reference.ts";
  import ReferenceContent from "./ReferenceContent.svelte";
  let { hideTip }: { hideTip: () => void } = $props();
  let dialog: HTMLDialogElement, sheet: HTMLDivElement;
  let selection = $state.raw<{
    item: Sample;
    hosted: boolean;
    dataset: string;
    request: Promise<Reference>;
    t: BenchmarkSession["t"];
  }>();
  export function show(
    item: Sample,
    dataset: string,
    { api, t, hosted }: BenchmarkSession,
  ) {
    const id = encodeURIComponent(item.id.slice(dataset.length + 1));
    const request = (
      hosted()
        ? publicCollection(dataset).then((data) => data.references.get(id))
        : api<Reference>("/api/" + dataset + "/" + id)
    ).then((data) => {
      if (!data || data.claim !== item.claim) throw Error();
      return data;
    });
    selection = { hosted: hosted(), item, dataset, request, t };
    dialog.showModal();
    sheet.scrollTop = 0;
  }
</script>

<dialog
  id="benchmark-reference"
  bind:this={dialog}
  aria-labelledby="reference-label reference-claim"
  class="wrap-anywhere"
  onclose={hideTip}
>
  <div
    class="report-sheet font-body text-[15px] leading-[1.5]"
    bind:this={sheet}
  >
    <!-- svelte-ignore a11y_autofocus (initial focus when the user opens this dialog) -->
    <button
      class="close"
      id="close-reference"
      aria-label={labels.t("Close")}
      autofocus
      onclick={() => dialog.close()}
    ></button>
    <small id="reference-label" class="block text-center">
      {labels.t("Full reference")}
    </small>
    <h3 id="reference-claim" class="my-(--space-3) font-display">
      {selection?.item.claim ?? ""}
    </h3>
    <small id="reference-id" class="block text-center">
      {[selection?.item.id, selection?.item.date].filter(Boolean).join(" · ")}
    </small>
    <div id="reference-body" aria-live="polite" class="my-(--space-4)">
      {#if selection}
        <div>
          {#await selection.request}
            {selection.t("Loading…")}
          {:then data}
            <strong
              class="block my-(--space-4) border-y border-line py-(--space-3) text-center font-display text-lg leading-[1.3] font-semibold"
            >
              {data.label ?? selection.t("No reference verdict")}
            </strong>
            <ReferenceContent {data} t={selection.t} />
          {:catch}
            {selection.t(
              !selection.hosted && selection.dataset === "averitec"
                ? "Reference unavailable. Save the full development set as ~/.armillary/averitec-reference.json."
                : "Dataset unavailable",
            )}
          {/await}
        </div>
      {/if}
    </div>
    <div class="report-actions">
      <button
        class="control compact"
        id="dismiss-reference"
        onclick={() => dialog.close()}
      >
        {labels.t("Dismiss")}
      </button>
    </div>
  </div>
</dialog>
