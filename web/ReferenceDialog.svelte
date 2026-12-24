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
  class="wrap-anywhere bg-panel text-ink border border-line rounded-lg p-0 overflow-hidden w-[min(94vw,600px)] max-w-none shadow-[0_12px_60px_#0006]"
  onclose={hideTip}
>
  <div
    class="report-sheet relative overflow-auto max-h-[84dvh] pt-6.5 pb-0 px-6 flex-1 min-w-0 max-[761px]:pt-5.5 max-[761px]:px-3.5 font-body text-[15px] leading-[1.5] font-normal"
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
    <small
      id="reference-label"
      class="block text-center text-muted font-mono text-[12px]/[1.5]"
    >
      {labels.t("Full reference")}
    </small>
    <h3
      id="reference-claim"
      class="my-(--space-3) font-display px-6 py-0 text-[clamp(21px,3vw,28px)] text-center wrap-anywhere"
    >
      {selection?.item.claim ?? ""}
    </h3>
    <small
      id="reference-id"
      class="block text-center text-muted font-mono text-[12px]/[1.5]"
    >
      {[selection?.item.id, selection?.item.date].filter(Boolean).join(" · ")}
    </small>
    <div
      id="reference-body"
      aria-live="polite"
      class="my-(--space-4) [&_h4]:mt-5 [&_h4]:mb-2 [&_h4]:font-semibold [&_p]:my-2 [&_a]:inline-block [&_a]:text-accent [&_a]:mr-3 [&_small]:mr-3 [&_small]:text-muted [&_small]:font-mono [&_small]:text-[12px]/[1.5]"
    >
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
    <div
      class="report-actions flex items-center justify-between sticky bottom-0 bg-panel pt-2.5 pb-2 px-0 mt-2 gap-1.5 border-t border-line"
    >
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
