<script lang="ts">
  import { methodState } from "../ui/method-state.svelte.ts";
  import CameraControls from "./CameraControls.svelte";
  import LayoutButtons from "./LayoutButtons.svelte";
  import {
    graphState,
    workbenchControls as controls,
  } from "./graph-state.svelte.ts";
  import { labels } from "./labels.svelte.ts";
  import { icon } from "../web/icons.ts";
  import type { Snippet } from "svelte";
  import Report from "./Report.svelte";
  let dialog = $state<Report>();
  let {
    report,
    journal,
    trace,
    summary,
    visible,
    replay,
  }: {
    report?: Snippet;
    journal?: Snippet;
    trace?: { tracing: boolean; start: () => void; finish: () => void };
    summary?: Snippet;
    visible?: boolean;
    replay?: {
      inspector: Snippet;
      report: Snippet;
      trigger: Snippet;
      log: Snippet;
      notesTitle: string;
      logLabel: string;
      nodesLabel: string;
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
</script>

<section id="example" hidden={!visible}>
  <div class="canvas">
    <div
      class="graph-controls flex flex-wrap items-center justify-center gap-1 pt-3"
      role="group"
      aria-label={labels.t("Graph layout")}
    >
      <LayoutButtons
        {live}
        view={controls.layout}
        choose={(view) => controls.choose?.(view)}
      />
      {#if live}<div class="control-row graph-pair">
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
      <div class="control-row">
        {#if live}<button
            id="view-knowledge"
            class="quiet"
            aria-haspopup="dialog"
            aria-controls="knowledge-view"
          >
            {@html icon("knowledge")}
            {labels.t("Browse")}
          </button><button
            id="branches-toggle"
            disabled={graphState.evidence}
            onclick={() => graphState.toggleBranches()}
            class="quiet"
            aria-label={labels.t(
              graphState.expanded
                ? "Collapse all branches"
                : "Expand all branches",
            )}
            title={labels.t(
              graphState.expanded
                ? "Collapse all branches"
                : "Expand all branches",
            )}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path
                d={graphState.expanded
                  ? "M6 4l6 6 6-6M6 20l6-6 6 6"
                  : "M6 9l6-6 6 6M6 15l6 6 6-6"}
              />
            </svg><span>
              {labels.t(graphState.expanded ? "Collapse all" : "Expand all")}
            </span>
          </button>{/if}
        <button
          id="notes-toggle"
          class="quiet"
          aria-expanded="false"
          aria-controls="notes"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linejoin="round"
          >
            <path d="M4 5h6v8l-4 6H3l3-6H3V5zm11 0h6v8l-4 6h-3l3-6h-3V5z" />
          </svg>
          {replay?.notesTitle ?? "Investigation log"}
        </button>
      </div>
      {#if replay}{@render replay.trigger()}{:else if !live}<button
          hidden={!visible}
          id="open-report"
          onclick={() => dialog?.open()}
        >
          {labels.t("Open report")}
        </button>{/if}
    </div>
    {#if live}<div
        id="case-summary"
        class="relative z-5 pointer-events-none flex flex-col items-start gap-1 pt-1 px-4 pb-2"
      >
        {@render summary?.()}
      </div>{/if}
    <div class="relative">
      <div class="left relative min-w-0 [--camera-space:150px]">
        <div class="relative">
          <div
            class={[
              "map relative",
              { panning: controls.panning, tracing: controls.tracing },
            ]}
          >
            <div class="plane absolute inset-0">
              <svg class="absolute inset-0 size-full" aria-hidden="true"></svg>
            </div>
          </div>
          <section
            hidden={replay?.detailHidden ?? true}
            inert={replay?.detailInert}
            data-above={replay?.detailAbove === undefined
              ? undefined
              : String(replay.detailAbove)}
            id={methodState.visible ? undefined : "detail"}
            aria-labelledby="detail-title"
            class={[
              "z-10 rounded-lg p-4",
              !live && "max-[760px]:[margin-block-end:var(--camera-space)]",
            ]}
          >
            <button
              class="close"
              type="button"
              id={methodState.visible ? undefined : "dismiss"}
              aria-label={labels.t("Close")}
              onclick={replay?.dismiss}
            ></button>
            <div
              id={methodState.visible ? undefined : "inspector"}
              aria-live="polite"
              class={{ "wrap-anywhere": !!replay }}
            >
              {@render replay?.inspector()}
            </div>
            <div class="mt-3 flex items-center gap-4">
              <button
                class={{ control: live, compact: live }}
                id={methodState.visible ? undefined : "connections"}
                aria-controls={replay ? "related" : undefined}
                aria-expanded={replay?.expanded}
                onclick={replay?.toggleConnections}
              >
                {replay?.connections ?? "Connections"}
              </button>
            </div>
          </section>
        </div>
        <div class="minimap-slot">
          {#if !live && !replay}
            <div class="trace-tools">
              <button id="trace" hidden={trace?.tracing} onclick={trace?.start}>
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
          <CameraControls {controls} />
        </div>
      </div>
      <div class="notes-slot">
        <aside id="notes" hidden inert aria-labelledby="notes-title">
          <div class="flex items-center justify-between pl-4 pr-14 py-4">
            <h3 id="notes-title">
              {replay?.notesTitle ?? "Investigation log"}
            </h3>
            <button
              class="close"
              id="notes-close"
              aria-label={labels.t("Close")}
            ></button>
          </div>
          {#if journal}{@render journal()}{:else}
            <div id="journal-tabs" role="tablist" aria-labelledby="notes-title">
              <button
                id="log-tab"
                role="tab"
                aria-controls="log-panel"
                aria-selected="true"
              >
                {replay?.logLabel ?? "Log"}
              </button>
              <button
                id="nodes-tab"
                role="tab"
                aria-controls="node-index"
                aria-selected="false"
                tabindex="-1"
              >
                {replay?.nodesLabel ?? "Nodes"}
              </button>
            </div>
            <div id="log-panel" role="tabpanel" aria-labelledby="log-tab">
              <div id="conversation">{@render replay?.log()}</div>
            </div>
            <div
              id="node-index"
              role="tabpanel"
              aria-labelledby="nodes-tab"
              hidden
            ></div>
          {/if}
        </aside>
      </div>
    </div>
    {#if report}{@render report()}{:else if replay}{@render replay.report()}{:else}<Report
        bind:this={dialog}
        {live}
      />{/if}
  </div>
</section>
