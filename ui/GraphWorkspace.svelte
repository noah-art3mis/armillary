<script lang="ts">
  import { branchButton, notesButton } from "./Actions.svelte";
  import { methodState } from "../ui/method-state.svelte.ts";
  import CameraControls from "./CameraControls.svelte";
  import LayoutButtons from "./LayoutButtons.svelte";
  import {
    graphState,
    workbenchControls as controls,
  } from "./graph-state.svelte.ts";
  import { labels } from "./labels.svelte.ts";
  import { icon } from "../web/icons.ts";
  import { onMount, type Snippet } from "svelte";
  import Report from "./Report.svelte";
  import { trackHeight } from "../prototype/chrome.ts";
  let toolbar: HTMLDivElement;
  onMount(() => {
    const disconnect = trackHeight(
      toolbar,
      document.documentElement,
      "--tools-height",
    );
    const release = onWorkspaceMount?.();
    return () => {
      disconnect();
      release?.();
    };
  });
  let dialog = $state<Report>();
  let {
    onWorkspaceMount,
    browse,
    summaryHost = $bindable(),
    notebook,
    references,
    detail,
    notes,
    report,
    journal,
    trace,
    summary,
    visible,
    replay,
  }: {
    onWorkspaceMount?: () => void | (() => void);
    browse?: () => void;
    summaryHost?: HTMLDivElement;
    notebook?: Snippet;
    references?: Snippet<[string[]]>;
    detail?: {
      inReport?: boolean;
      above?: boolean;
      inspector: Snippet;
      visible: boolean;
      id?: string;
      dismiss: () => void;
      connections?: () => void;
    };
    notes?: {
      open: boolean;
      toggle: () => void;
      close: () => void;
      covered: boolean;
    };
    report?: Snippet<[Snippet]>;
    journal?: Snippet;
    trace?: { tracing: boolean; start: () => void; finish: () => void };
    summary?: Snippet;
    visible?: boolean;
    replay?: {
      inspector: Snippet;
      inReport?: boolean;
      report: Snippet<[Snippet]>;
      trigger: Snippet;
      notesTitle: string;
      connections: string;
      expanded: boolean;
      detailHidden: boolean;
      detailInert: boolean;
      detailAbove?: boolean;
      dismiss: () => void;
      toggleConnections: () => void;
    };
  } = $props();
  const live = $derived(!!journal);
  const inReport = $derived(replay?.inReport ?? detail?.inReport ?? false);
</script>

{#snippet detailView()}
  <section
    hidden={replay?.detailHidden ?? !detail?.visible}
    inert={replay?.detailInert ?? detail?.above !== undefined}
    data-above={replay?.detailAbove ?? detail?.above}
    popover={inReport ? "manual" : undefined}
    {@attach (node) => {
      if (inReport && !node.matches(":popover-open")) node.showPopover();
    }}
    id={methodState.visible ? undefined : "detail"}
    aria-labelledby="detail-title"
    class={[
      "z-10 bg-panel rounded-lg p-4 row-start-1 col-start-1 max-[641px]:text-[14px] [&:not(:popover-open)]:w-[min(460px,94%)] [&:not(:popover-open)]:border [&:not(:popover-open)]:shadow-[0_10px_30px_#0007]",
      live
        ? "border-line overflow-auto overscroll-contain [&:not(:popover-open)]:max-h-[min(53dvh,480px)] max-[960px]:[&:not(:popover-open)]:max-h-[47dvh]"
        : "[&:not(:popover-open)]:border-muted",
      !live && "max-[760px]:[margin-block-end:var(--camera-space)]",
    ]}
  >
    <button
      class="close"
      type="button"
      id={methodState.visible ? undefined : "dismiss"}
      aria-label={labels.t("Close")}
      onclick={replay?.dismiss ?? detail?.dismiss}
    ></button>
    <div
      data-event={detail?.id}
      tabindex="-1"
      id={methodState.visible ? undefined : "inspector"}
      aria-live="polite"
      class={{ "wrap-anywhere": !!replay }}
    >
      {@render replay?.inspector()}{@render detail?.inspector()}
    </div>
    <div class="mt-3 flex items-center gap-4">
      <button
        class={live
          ? "control compact underline underline-offset-[3px]"
          : "p-0 border-0 text-accent hover:text-ink bg-none bg-transparent underline underline-offset-[3px]"}
        id={methodState.visible ? undefined : "connections"}
        aria-controls={replay ? "related" : undefined}
        aria-expanded={replay?.expanded}
        hidden={live && !detail?.connections}
        onclick={replay?.toggleConnections ?? detail?.connections}
      >
        {replay?.connections ?? "Connections"}
      </button>
    </div>
  </section>
{/snippet}

<section id="example" hidden={!visible}>
  <div class="canvas">
    <div
      class={[
        "graph-controls sticky top-(--header-height) z-12 bg-transparent pointer-events-none flex flex-wrap items-center justify-center gap-1 pt-3 pb-2",
        live
          ? "flex-row w-fit max-w-full mx-auto px-4 [@media(max-width:959px)]:px-2"
          : "flex-col px-2",
      ]}
      bind:this={toolbar}
      role="group"
      aria-label={labels.t("Graph layout")}
    >
      <LayoutButtons
        {live}
        view={controls.layout}
        choose={(view) => controls.choose?.(view)}
      />
      {#if live}<div
          class="control-row graph-pair flex flex-wrap items-center justify-center gap-0 bg-panel border border-line rounded-(--radius-control) [&>button]:rounded-none [&>button:first-child]:rounded-l-(--radius-control) [&>button:last-child]:rounded-r-(--radius-control)"
        >
          <button
            id="open-investigation"
            class="quiet"
            aria-pressed={!graphState.evidence}
            onclick={() => graphState.project(false)}
          >
            {@html icon("search")}
            {labels.t("Investigation")}
          </button><button
            id="open-evidence"
            class="quiet"
            aria-pressed={graphState.evidence}
            onclick={() => graphState.project(true)}
          >
            {@html icon("evidence")}
            {labels.t("Evidence")}
          </button>
        </div>{/if}
      <div
        class={[
          "control-row flex items-center justify-center gap-[5px]",
          live && "flex-wrap",
        ]}
      >
        {#if live}<button
            id="view-knowledge"
            onclick={browse}
            class="quiet"
            aria-haspopup="dialog"
            aria-controls="knowledge-view"
          >
            {@html icon("knowledge")}
            {labels.t("Browse")}
          </button>{@render branchButton(graphState.expanded, {
            id: "branches-toggle",
            disabled: graphState.evidence,
            onclick: () => graphState.toggleBranches(),
          })}{/if}
        {@render notesButton(
          notes?.open ?? false,
          {
            id: "notes-toggle",
            onclick: notes?.toggle,
            "aria-controls": "notes",
          },
          replay?.notesTitle,
        )}
      </div>
      {#if replay}{@render replay.trigger()}{:else if !live}<button
          hidden={!visible}
          id="open-report"
          class="bg-accent text-paper font-semibold"
          onclick={() => dialog?.open()}
        >
          {labels.t("Open report")}
        </button>{/if}
    </div>
    {#if live}<div
        id="case-summary"
        bind:this={summaryHost}
        class="relative z-5 pointer-events-none [&>*]:pointer-events-auto flex flex-col items-start gap-1 pt-1 px-4 pb-2"
      >
        {@render summary?.()}
      </div>{/if}
    <div class="relative">
      <div
        inert={notes?.covered}
        class="left relative min-w-0 [--camera-space:150px]"
      >
        <div class="relative grid grid-cols-1">
          <div
            class={[
              "map relative row-start-1 col-start-1",
              { panning: controls.panning, tracing: controls.tracing },
            ]}
          >
            <div class="plane absolute inset-0">
              <svg
                class="absolute inset-0 size-full overflow-visible"
                aria-hidden="true"
              ></svg>
            </div>
          </div>
          {#if !inReport}{@render detailView()}{/if}
        </div>
        <div
          class={[
            "minimap-slot items-center bottom-3 w-max z-4 pointer-events-none",
            live
              ? "absolute grid grid-cols-[auto_auto] gap-1 ms-3 me-auto my-0"
              : "flex flex-col sticky mt-[calc(-1*var(--camera-space))] mb-0 mr-3 ml-auto",
            replay && "max-[960px]:mt-[35px]",
          ]}
        >
          {#if !live && !replay}
            <div
              class="trace-tools absolute right-[calc(100%_+_12px)] bottom-0 whitespace-nowrap"
            >
              <button
                id="trace"
                class="bg-accent text-paper font-semibold"
                hidden={trace?.tracing}
                onclick={trace?.start}
              >
                Trace evidence
              </button><button
                id="skip"
                onclick={trace?.finish}
                hidden={!trace?.tracing}
              >
                Skip
              </button>
            </div>
          {/if}
          <CameraControls {controls} {live} />
        </div>
      </div>
      <div class="notes-slot">
        <aside
          id="notes"
          class={[
            "sticky bg-panel top-[calc(var(--header-height)_+_10px)] max-h-none border border-line rounded-xl shadow-[0_10px_32px_#0005] overflow-hidden text-ink pointer-events-auto flex-col [&:not([hidden])]:flex",
            live ? "h-full" : "h-[calc(100dvh_-_var(--header-height)_-_26px)]",
          ]}
          hidden={!notes?.open}
          inert={!notes?.open}
          aria-labelledby="notes-title"
        >
          <div
            class={[
              "flex items-center justify-between pl-4 pr-14 py-4",
              live && "gap-2 flex-wrap",
            ]}
          >
            <h3 id="notes-title" class={["text-[18px]", live && "m-0"]}>
              {replay?.notesTitle ?? "Investigation log"}
            </h3>
            <button
              class="close"
              id="notes-close"
              onclick={notes?.close}
              aria-label={labels.t("Close")}
            ></button>
          </div>
          {@render journal?.()}{@render notebook?.()}
        </aside>
      </div>
    </div>
    {#if report}{@render report(
        detailView,
      )}{:else if replay}{@render replay.report(detailView)}{:else}<Report
        bind:this={dialog}
        {references}
        {live}
      />{/if}
  </div>
</section>
