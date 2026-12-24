<script lang="ts">
  import { labels } from "../ui/labels.svelte.ts";
  import { publicCollection } from "./public-benchmarks.ts";
  import Credits from "./Credits.svelte";
  let controller: AbortController | undefined;
  import { icon } from "./icons.ts";
  import { flushSync, onMount } from "svelte";
  import {
    benchmarkRequests,
    datasets,
    matchingCases,
    shuffled,
    type Sample,
    type Dataset,
    type BenchmarkSession,
  } from "./benchmarks.ts";
  import { showTooltip } from "./costs.ts";
  import BenchmarkRow from "./BenchmarkRow.svelte";
  import ReferenceDialog from "./ReferenceDialog.svelte";

  let dialog: HTMLDialogElement,
    list: HTMLDivElement,
    tip: HTMLDivElement,
    reference: ReferenceDialog;
  let table = $state<HTMLTableElement>();
  const tabs: HTMLButtonElement[] = [];
  let session = $state.raw<BenchmarkSession>();
  const t = $derived(session?.t ?? ((key: string) => key));
  let dataset = $state.raw(datasets[0]);
  let cases = $state.raw<Sample[]>([]);
  let query = $state("");
  let loading = $state(false);
  let error = $state<string>();
  let visible = $state(0);
  const matches = $derived(matchingCases(cases, query));
  const count = $derived(
    error !== undefined
      ? ""
      : loading
        ? t("Loading…")
        : matches.length
          ? matches.length + " / " + cases.length
          : t("No matching cases"),
  );
  let title = $state(""),
    description = $state("");
  function showTip(button: HTMLButtonElement, label: string, help: string) {
    flushSync(() => {
      title = label;
      description = help;
    });
    showTooltip(button, tip);
  }
  function hideTip() {
    tip.hidePopover();
  }
  function openReference(item: Sample) {
    if (session) reference.show(item, dataset.id, session);
  }

  // Add just enough rows to fill the scrollport, including after a resize.
  function fill() {
    if (!dialog.open) return;
    while (
      visible < matches.length &&
      list.scrollHeight <= list.scrollTop + list.clientHeight + 1
    ) {
      flushSync(() => {
        visible++;
      });
    }
  }
  let resize: ResizeObserver;
  function filter(search: string, items: Sample[]) {
    hideTip();
    flushSync(() => {
      query = search;
      cases = items;
      visible = 0;
    });
    list.scrollTop = 0;
    fill();
  }
  let pending: Promise<Sample[]> | undefined;
  async function load(next: Dataset) {
    if (!session) return;
    resize.disconnect();
    hideTip();
    dataset = next;
    query = "";
    loading = true;
    error = undefined;
    cases = [];
    visible = 0;
    controller?.abort();
    controller = new AbortController();
    const request = session.hosted()
      ? publicCollection(next.id, controller.signal).then((data) =>
          data.samples.slice(),
        )
      : session.api<Sample[]>("/api/" + next.id);
    pending = request;
    try {
      const items = await request;
      if (request !== pending || !dialog.open) return;
      loading = false;
      filter("", items);
      resize.observe(list);
      if (table) resize.observe(table);
    } catch (e) {
      if (request !== pending || !dialog.open) return;
      error = t(e instanceof Error ? e.message : String(e));
      loading = false;
    }
  }
  function switchTab(event: KeyboardEvent, index: number) {
    const last = datasets.length - 1;
    const keys: Record<string, number> = {
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowRight: index === last ? 0 : index + 1,
      Home: 0,
      End: last,
    };
    const next = keys[event.key];
    if (next === undefined) return;
    event.preventDefault();
    tabs[next].focus();
    tabs[next].click();
  }
  onMount(() => {
    resize = new ResizeObserver(fill);
    const unsubscribe = benchmarkRequests.subscribe((options) => {
      if (!options) return;
      session = options;
      dialog.showModal();
      void load(dataset);
    });
    return () => {
      unsubscribe();
      resize.disconnect();
    };
  });
</script>

<svelte:window onresize={hideTip} />
<dialog
  id="benchmark"
  aria-labelledby="benchmark-title"
  bind:this={dialog}
  class="wrap-anywhere font-body text-[15px] leading-[1.45] open:flex open:flex-col open:gap-(--space-3)"
  onclose={() => {
    controller?.abort();
    resize.disconnect();
    hideTip();
  }}
  oncancel={(event) => {
    if (tip.matches(":popover-open")) {
      event.preventDefault();
      hideTip();
    }
  }}
>
  <button
    id="close-benchmark"
    class="close"
    aria-label={labels.t("Close")}
    onclick={() => dialog.close()}
  ></button>
  <h3
    id="benchmark-title"
    class="font-display text-[26px] leading-[1.2] font-medium"
  >
    {labels.t("Benchmark cases")}
  </h3>
  <div
    id="benchmark-tip"
    role="tooltip"
    popover="manual"
    bind:this={tip}
    class="pointer-events-none w-fit max-w-[min(32ch,90vw)] p-(--space-3)"
  >
    <strong class="block mb-(--space-1)">{title}</strong>
    <div>{description}</div>
  </div>
  <div
    id="benchmark-tabs"
    role="tablist"
    aria-label={labels.t("Dataset")}
    class="flex justify-center border-b border-line"
  >
    {#each datasets as item, index (item.id)}
      <button
        class="dataset-tab flex-1 max-w-40"
        id={"tab-" + item.id}
        bind:this={tabs[index]}
        role="tab"
        aria-controls="benchmark-panel"
        aria-selected={item === dataset}
        tabindex={item === dataset ? 0 : -1}
        onclick={() => {
          if (item !== dataset) void load(item);
        }}
        onkeydown={(event) => switchTab(event, index)}
      >
        {item.name}
      </button>
    {/each}
  </div>
  <div
    id="benchmark-panel"
    role="tabpanel"
    aria-labelledby={"tab-" + dataset.id}
    class="flex flex-col gap-(--space-3)"
  >
    <p id="benchmark-description" class="text-[14px] text-muted">
      <span>{t(dataset.description)}</span>
      {#if session?.hosted()}<Credits {dataset} />{:else}<a
          href={dataset.url}
          class="inline-block whitespace-nowrap text-accent"
          target="_blank"
          rel="noreferrer"
        >
          {t("Original benchmark")}
        </a>{/if}
    </p>
    <div
      class="benchmark-tools flex items-center justify-between gap-(--space-2)"
    >
      <input
        class="control text-left"
        id="benchmark-search"
        type="search"
        aria-label={labels.t("Search claims or case IDs")}
        placeholder={labels.t("Search claims or case IDs")}
        value={query}
        disabled={loading || error !== undefined}
        oninput={(event) => filter(event.currentTarget.value, cases)}
      />
      <button
        class="control"
        id="benchmark-shuffle"
        disabled={matches.length < 2}
        onclick={() => filter(query, shuffled(cases, matches))}
      >
        {@html icon("shuffle")}{labels.t("Shuffle")}
      </button>
    </div>
    <div
      class="benchmark-meta flex items-center justify-between gap-(--space-2) text-[13px] text-muted"
    >
      <span
        role="status"
        id="benchmark-count"
        class="font-mono text-[12px] leading-[1.5]"
      >
        {count}
      </span>
      <label class="flex cursor-pointer items-center gap-(--space-2) text-ink">
        <input type="checkbox" id="benchmark-details" checked />
        {labels.t("Show benchmark details")}
      </label>
    </div>
    <div
      id="benchmark-list"
      class="overflow-auto overscroll-contain wrap-anywhere"
      bind:this={list}
      onscroll={() => {
        hideTip();
        fill();
      }}
    >
      {#if error !== undefined}{error}
      {:else}
        <table
          class="w-full table-fixed border-spacing-0 text-left text-[14px]"
          bind:this={table}
          data-benchmark={dataset.id}
          aria-labelledby={"tab-" + dataset.id}
          hidden={!loading && !matches.length}
        >
          <thead>
            <tr>
              {#each ["Claim", ...dataset.columns.map(([, label]) => label), "Options"] as label (label)}
                <th
                  scope="col"
                  class="sticky top-0 z-[1] bg-paper align-bottom text-[13px] font-semibold"
                >
                  {t(label)}
                </th>
              {/each}
            </tr>
          </thead>
          {#if session}
            {#each matches.slice(0, visible) as index (cases[index].id)}
              <BenchmarkRow
                item={cases[index]}
                columns={dataset.columns}
                {t}
                openSample={session.openSample}
                {openReference}
                {showTip}
                {hideTip}
              />
            {/each}
          {/if}
        </table>
      {/if}
    </div>
  </div>
</dialog>
<ReferenceDialog bind:this={reference} {hideTip} />
